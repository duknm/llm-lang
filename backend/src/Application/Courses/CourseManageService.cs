// LỊCH SỬ THAY ĐỔI
// 2026-12-23: xóa khóa, chương, bài thử lại một lần khi deadlock với nơi đang lưu từ của bài
// 2026-12-23: lưu ngôn ngữ và Track của khóa học
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ phần bài tập: kiểm tra bài tập khi xuất bản / lưu bài học, bài nộp gần nhất của học viên

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Courses;

public class CourseManageService(IAppDbContext db, ICurrentUser user, CourseService courses)
{
    public async Task<IReadOnlyList<CourseListItem>> ListAsync(CancellationToken ct)
    {
        var userId = user.RequireEditor();
        var isAdmin = user.IsAdmin;
        return await db.Courses.AsNoTracking().Where(c => isAdmin || c.OwnerId == userId)
            .OrderBy(c => c.OrderIndex).ThenBy(c => c.Id)
            .Select(CourseService.ToListItem).ToListAsync(ct);
    }

    public async Task<CourseDetailResponse> GetAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var summary = await GetSummaryAsync(id, ct);
        user.EnsureCanEdit(summary.OwnerId);
        return await courses.GetDetailAsync(summary, ct);
    }

    /// <summary>
    /// Enrolled learners with progress (same rules as the learner's own view).
    /// A fixed number of queries, whatever the number of learners.
    /// </summary>
    public async Task<IReadOnlyList<CourseLearnerResponse>> GetLearnersAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Courses.AsNoTracking().Where(c => c.Id == id).Select(c => (Guid?)c.OwnerId)
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(ownerId);

        var lessons = await CourseOutline.GetLessonsAsync(db, id, ct);

        var learners = await db.Enrollments.AsNoTracking()
            .Where(e => e.CourseId == id)
            .OrderBy(e => e.CreatedAt).ThenBy(e => e.UserId)
            .Select(e => new
            {
                e.UserId,
                e.User.DisplayName,
                e.User.Email,
                EnrolledAt = e.CreatedAt,
            })
            .ToListAsync(ct);

        var completed = await CourseOutline.GetCompletedLessonIdsByUserAsync(
            db, learners.Select(l => l.UserId).ToList(), lessons.Select(l => l.Id).ToList(), ct);

        return learners.Select(l =>
            {
                var done = completed.GetValueOrDefault(l.UserId)?.Count ?? 0;
                return new CourseLearnerResponse(
                    l.UserId, l.DisplayName, l.Email, l.EnrolledAt, done, lessons.Count,
                    CourseOutline.ProgressPercent(done, lessons.Count));
            })
            .ToList();
    }

    public async Task<CourseListItem> SaveCourseAsync(Guid? id, UpsertCourseRequest request, CancellationToken ct)
    {
        var editorId = user.RequireEditor();
        var course = id is { } courseId ? await FindCourseAsync(courseId, ct) : new Course { OwnerId = editorId };
        var slug = request.Slug.Trim().ToLowerInvariant();
        if (await SlugExistsAsync(slug, course.Id, ct))
            throw new ConflictException("Đường dẫn khóa học đã được sử dụng.");
        var languageCode = request.LanguageCode.Trim();
        var languageId = await db.Languages.Where(l => l.Code == languageCode).Select(l => (Guid?)l.Id)
            .SingleOrDefaultAsync(ct) ?? throw new BadRequestException(ErrorMessages.LanguageNotFound);

        course.Slug = slug;
        course.Title = request.Title.Trim();
        course.Description = request.Description?.Trim() ?? string.Empty;
        course.Level = request.Level!.Value;
        if (request.ThumbnailUrl is { } thumbnail)
            course.ThumbnailUrl = string.IsNullOrWhiteSpace(thumbnail) ? null : thumbnail.Trim();
        course.LanguageId = languageId;
        course.Track = string.IsNullOrWhiteSpace(request.Track) ? null : request.Track.Trim();
        course.OrderIndex = request.OrderIndex;
        course.SequentialLock = request.SequentialLock;
        if (id is null)
            db.Courses.Add(course);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            if (await SlugExistsAsync(slug, course.Id, ct))
                throw new ConflictException("Đường dẫn khóa học đã được sử dụng.");
            throw;
        }

        return await GetSummaryAsync(course.Id, ct);
    }

    public async Task<CourseListItem> TogglePublishAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var course = await FindCourseAsync(id, ct);

        course.Status = course.Status == CourseStatus.Draft ? CourseStatus.Published : CourseStatus.Draft;
        await db.SaveChangesAsync(ct);
        return await GetSummaryAsync(id, ct);
    }

    public async Task DeleteCourseAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Courses.Remove(await FindCourseAsync(id, ct));
        await db.SaveRetryingDeadlockAsync(ct);
    }

    public async Task<Guid> SaveChapterAsync(Guid? id, UpsertChapterRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        Chapter chapter;
        if (id is { } chapterId)
        {
            chapter = await FindChapterAsync(chapterId, ct);
            if (chapter.CourseId != request.CourseId)
                throw new BadRequestException("Chương không thuộc khóa học này.");
        }
        else
        {
            await FindCourseAsync(request.CourseId, ct);
            chapter = new Chapter { CourseId = request.CourseId };
            db.Chapters.Add(chapter);
        }
        chapter.Title = request.Title.Trim();
        chapter.OrderIndex = request.OrderIndex;
        await db.SaveChangesAsync(ct);
        return chapter.Id;
    }

    public async Task DeleteChapterAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Chapters.Remove(await FindChapterAsync(id, ct));
        await db.SaveRetryingDeadlockAsync(ct);
    }

    public async Task<Guid> SaveLessonAsync(Guid? id, UpsertLessonRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        var lesson = id is { } lessonId ? await FindLessonAsync(lessonId, ct) : new Lesson();
        var chapter = await FindChapterAsync(request.ChapterId, ct);

        lesson.ChapterId = chapter.Id;
        lesson.Title = request.Title.Trim();
        lesson.ContentMarkdown = request.ContentMarkdown ?? string.Empty;
        lesson.VideoUrl = string.IsNullOrWhiteSpace(request.VideoUrl) ? null : request.VideoUrl.Trim();
        lesson.OrderIndex = request.OrderIndex;
        if (id is null)
            db.Lessons.Add(lesson);
        await db.SaveChangesAsync(ct);
        return lesson.Id;
    }

    public async Task DeleteLessonAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Lessons.Remove(await FindLessonAsync(id, ct));
        await db.SaveRetryingDeadlockAsync(ct);
    }

    private async Task<Course> FindCourseAsync(Guid id, CancellationToken ct)
    {
        var course = await db.Courses.FindAsync([id], ct) ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(course.OwnerId);
        return course;
    }

    private async Task<Chapter> FindChapterAsync(Guid id, CancellationToken ct)
    {
        var chapter = await db.Chapters.Include(ch => ch.Course).SingleOrDefaultAsync(ch => ch.Id == id, ct)
            ?? throw new NotFoundException("Không tìm thấy chương.");
        user.EnsureCanEdit(chapter.Course.OwnerId);
        return chapter;
    }

    private async Task<Lesson> FindLessonAsync(Guid id, CancellationToken ct)
    {
        var lesson = await db.Lessons.Include(l => l.Chapter).ThenInclude(ch => ch.Course)
            .SingleOrDefaultAsync(l => l.Id == id, ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
        user.EnsureCanEdit(lesson.Chapter.Course.OwnerId);
        return lesson;
    }

    private async Task<CourseListItem> GetSummaryAsync(Guid id, CancellationToken ct) =>
        await db.Courses.AsNoTracking().Where(c => c.Id == id).Select(CourseService.ToListItem).SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException(ErrorMessages.CourseNotFound);

    private Task<bool> SlugExistsAsync(string slug, Guid excludeId, CancellationToken ct) =>
        db.Courses.AnyAsync(c => c.Slug == slug && c.Id != excludeId, ct);
}
