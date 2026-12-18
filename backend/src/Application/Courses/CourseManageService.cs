using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses.Dtos;
using CodeForge.Application.Lessons.Dtos;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Courses;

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
    /// Enrolled learners with progress (same rules as the learner's own view) and latest submission.
    /// A fixed number of queries, whatever the number of learners.
    /// </summary>
    public async Task<IReadOnlyList<CourseLearnerResponse>> GetLearnersAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Courses.AsNoTracking().Where(c => c.Id == id).Select(c => (Guid?)c.OwnerId)
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(ownerId);

        var lessons = await CourseOutline.GetLessonsAsync(db, id, ct);
        var problemIds = lessons.Where(l => l.ProblemId.HasValue).Select(l => l.ProblemId!.Value).Distinct().ToList();

        var learners = await db.Enrollments.AsNoTracking()
            .Where(e => e.CourseId == id)
            .OrderBy(e => e.CreatedAt).ThenBy(e => e.UserId)
            .Select(e => new
            {
                e.UserId,
                e.User.DisplayName,
                e.User.Email,
                EnrolledAt = e.CreatedAt,
                LastSubmission = db.Submissions
                    .Where(s => s.UserId == e.UserId && problemIds.Contains(s.ProblemId))
                    .OrderByDescending(s => s.CreatedAt).ThenByDescending(s => s.Id)
                    .Select(s => new { s.Problem.Code, s.Verdict, s.CreatedAt })
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        var completed = await CourseOutline.GetCompletedLessonIdsByUserAsync(
            db, learners.Select(l => l.UserId).ToList(), lessons.Select(l => (l.Id, l.ProblemId)).ToList(), ct);

        return learners.Select(l =>
            {
                var done = completed.GetValueOrDefault(l.UserId)?.Count ?? 0;
                return new CourseLearnerResponse(
                    l.UserId, l.DisplayName, l.Email, l.EnrolledAt, done, lessons.Count,
                    CourseOutline.ProgressPercent(done, lessons.Count),
                    l.LastSubmission is { } last ? new LearnerLastSubmission(last.Code, last.Verdict, last.CreatedAt) : null);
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

        course.Slug = slug;
        course.Title = request.Title.Trim();
        course.Description = request.Description?.Trim() ?? string.Empty;
        course.Level = request.Level!.Value;
        if (request.ThumbnailUrl is { } thumbnail)
            course.ThumbnailUrl = string.IsNullOrWhiteSpace(thumbnail) ? null : thumbnail.Trim();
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
        if (course.Status == CourseStatus.Draft &&
            await db.Lessons.AnyAsync(l => l.Chapter.CourseId == id && l.Problem != null && !l.Problem.IsPublic, ct))
            throw new BadRequestException("Hãy công khai các bài tập đính kèm trước khi xuất bản khóa học.");

        course.Status = course.Status == CourseStatus.Draft ? CourseStatus.Published : CourseStatus.Draft;
        await db.SaveChangesAsync(ct);
        return await GetSummaryAsync(id, ct);
    }

    public async Task DeleteCourseAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Courses.Remove(await FindCourseAsync(id, ct));
        await db.SaveChangesAsync(ct);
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
        await db.SaveChangesAsync(ct);
    }

    public async Task<Guid> SaveLessonAsync(Guid? id, UpsertLessonRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        var lesson = id is { } lessonId ? await FindLessonAsync(lessonId, ct) : new Lesson();
        var chapter = await FindChapterAsync(request.ChapterId, ct);

        if (request.ProblemId is { } problemId)
        {
            var problem = await db.Problems.AsNoTracking().Where(p => p.Id == problemId)
                .Select(p => new { p.OwnerId, p.IsPublic }).SingleOrDefaultAsync(ct);
            if (problem is null || (!problem.IsPublic && !user.CanEdit(problem.OwnerId)))
                throw new NotFoundException(ErrorMessages.ProblemNotFound);
            if (!problem.IsPublic && chapter.Course.Status == CourseStatus.Published)
                throw new BadRequestException("Khóa học đã xuất bản chỉ có thể dùng bài tập công khai.");
        }

        lesson.ChapterId = chapter.Id;
        lesson.Title = request.Title.Trim();
        lesson.ContentMarkdown = request.ContentMarkdown ?? string.Empty;
        lesson.VideoUrl = string.IsNullOrWhiteSpace(request.VideoUrl) ? null : request.VideoUrl.Trim();
        lesson.ProblemId = request.ProblemId;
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
        await db.SaveChangesAsync(ct);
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
