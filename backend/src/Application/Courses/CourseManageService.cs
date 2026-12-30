// LỊCH SỬ THAY ĐỔI
// 2026-12-30: lưu được khóa không gắn ngôn ngữ; khóa đã có từ thì không gỡ ngôn ngữ
// 2026-12-29: theo QuizManageService.Apply mới
// 2026-12-28: nhập chương, bài, từ và quiz từ file (ImportChaptersAsync)
// 2026-12-25: xuất bản khóa vừa bị xóa thì trả 404
// 2026-12-25: lưu Visibility, xem và đổi mã mời, xóa người học khỏi khóa; khóa bị xóa lúc đang lưu thì trả 404
// 2026-12-24: không cho chuyển bài học sang khóa khác; xóa thứ người khác vừa xóa thì trả 404
// 2026-12-23: chuyển GetLearnersAsync sang CourseProgressService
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
using Llm.Application.Quizzes;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Courses;

public class CourseManageService(IAppDbContext db, ICurrentUser user, CourseService courses)
{
    private const int MaxInviteCodeTries = 5;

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

    public async Task<CourseListItem> SaveCourseAsync(Guid? id, UpsertCourseRequest request, CancellationToken ct)
    {
        var editorId = user.RequireEditor();
        var course = id is { } courseId ? await FindCourseAsync(courseId, ct) : new Course { OwnerId = editorId };
        var slug = request.Slug.Trim().ToLowerInvariant();
        if (await SlugExistsAsync(slug, course.Id, ct))
            throw new ConflictException("Đường dẫn khóa học đã được sử dụng.");
        var languageId = await FindLanguageAsync(request.LanguageCode!, ct);
        // Learners' review cards take their language and voice from the course.
        if (languageId is null && course.LanguageId is not null
            && await db.LessonWords.AnyAsync(w => w.Lesson.Chapter.CourseId == course.Id, ct))
            throw new ConflictException(ErrorMessages.CourseLanguageInUse);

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
        // A page from before this field leaves it out. That must never open a private course to everyone.
        if (request.Visibility is { } visibility)
            course.Visibility = visibility;
        var needsCode = course.Visibility == CourseVisibility.Private && course.InviteCode is null;
        if (needsCode)
            course.InviteCode = InviteCode.Generate();
        if (id is null)
            db.Courses.Add(course);

        await SaveCourseRowAsync(course, needsCode, ct);
        return await GetSummaryAsync(course.Id, ct);
    }

    public async Task<InviteCodeResponse> GetInviteCodeAsync(Guid id, CancellationToken ct) =>
        new((await FindPrivateCourseAsync(id, ct)).InviteCode!);

    /// <summary>The old code stops working at once. Who is already in the course stays in.</summary>
    public async Task<InviteCodeResponse> ChangeInviteCodeAsync(Guid id, CancellationToken ct)
    {
        var course = await FindPrivateCourseAsync(id, ct);
        course.InviteCode = InviteCode.Generate();
        await SaveCourseRowAsync(course, true, ct);

        // Of two changes at the same time the last one wins: answer with the code that works, not with ours.
        return new(await db.Courses.AsNoTracking().Where(c => c.Id == id).Select(c => c.InviteCode).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.CourseNotFound));
    }

    /// <summary>Only ends the enrollment. Progress, attempts and review cards stay, and show again after joining again.</summary>
    public async Task RemoveLearnerAsync(Guid courseId, Guid userId, CancellationToken ct)
    {
        user.RequireEditor();
        var course = await FindCourseAsync(courseId, ct);
        // The owner is never a learner of the class (CourseProgressService.ClassEnrollments).
        var enrollment = userId == course.OwnerId
            ? null
            : await db.Enrollments.SingleOrDefaultAsync(e => e.CourseId == courseId && e.UserId == userId, ct);
        db.Enrollments.Remove(enrollment ?? throw new NotFoundException(ErrorMessages.LearnerNotFound));
        await SaveDeleteAsync(ErrorMessages.LearnerNotFound, ct);
    }

    public async Task<CourseListItem> TogglePublishAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var course = await FindCourseAsync(id, ct);

        course.Status = course.Status == CourseStatus.Draft ? CourseStatus.Published : CourseStatus.Draft;
        await SaveCourseRowAsync(course, false, ct);
        return await GetSummaryAsync(id, ct);
    }

    public async Task DeleteCourseAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Courses.Remove(await FindCourseAsync(id, ct));
        await SaveDeleteAsync(ErrorMessages.CourseNotFound, ct);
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
        Fill(chapter, request.Title, request.OrderIndex);
        await db.SaveChangesAsync(ct);
        return chapter.Id;
    }

    /// <summary>
    /// Adds the chapters of a file at the end of the course, all or nothing. A title the course already has is a 409, so
    /// importing again after a lost answer adds nothing twice.
    /// </summary>
    public async Task<ImportChaptersResponse> ImportChaptersAsync(Guid courseId, ImportChaptersRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        await FindCourseAsync(courseId, ct);

        // Two imports at the same time: the second one waits here, then finds the chapters of the first.
        await using var transaction = await db.LockCourseAsync(courseId, ct);
        var stored = await db.Courses.Where(c => c.Id == courseId)
            .Select(c => c.Chapters.Select(ch => new { ch.Title, ch.OrderIndex }).ToList())
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.CourseNotFound);

        var chapters = request.Chapters!;
        var storedTitles = stored.Select(ch => ChapterTitleKey(ch.Title)).ToHashSet();
        var taken = chapters.Select(ch => ch.Title!.Trim()).Where(title => storedTitles.Contains(ChapterTitleKey(title))).ToList();
        if (taken.Count > 0)
            throw new ConflictException(string.Format(ErrorMessages.ImportChaptersExistFormat, string.Join(", ", taken.Select(t => $"\"{t}\""))));

        var lastOrder = stored.Select(ch => ch.OrderIndex).DefaultIfEmpty(0).Max();
        int lessonCount = 0, wordCount = 0, questionCount = 0;
        foreach (var chapterInput in chapters)
        {
            var chapter = new Chapter { CourseId = courseId };
            Fill(chapter, chapterInput.Title!, ++lastOrder);
            db.Chapters.Add(chapter);

            var lessons = chapterInput.Lessons!;
            for (var i = 0; i < lessons.Count; i++)
            {
                var input = lessons[i];
                var lesson = new Lesson();
                Fill(lesson, new UpsertLessonRequest(chapter.Id, input.Title!, input.ContentMarkdown, input.VideoUrl, i + 1));
                db.Lessons.Add(lesson);
                lessonCount++;

                if (input.Words is { Count: > 0 } words)
                {
                    LessonWordManageService.Apply(db, lesson.Id, null, [], words);
                    wordCount += words.Count;
                }
                if (input.Quiz is { } quiz)
                {
                    QuizManageService.Apply(db, db.Quizzes.Add(new Quiz { LessonId = lesson.Id }).Entity, [], quiz);
                    questionCount += quiz.Questions.Count;
                }
            }
        }

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new ImportChaptersResponse(chapters.Count, lessonCount, wordCount, questionCount);
    }

    /// <summary>Two titles with the same key count as the same chapter when importing.</summary>
    internal static string ChapterTitleKey(string title) => QuizGrading.CleanLine(title).ToLowerInvariant();

    public async Task DeleteChapterAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Chapters.Remove(await FindChapterAsync(id, ct));
        await SaveDeleteAsync(ErrorMessages.ChapterNotFound, ct);
    }

    public async Task<Guid> SaveLessonAsync(Guid? id, UpsertLessonRequest request, CancellationToken ct)
    {
        user.RequireEditor();
        var lesson = id is { } lessonId ? await FindLessonAsync(lessonId, ct) : new Lesson();
        var chapter = await FindChapterAsync(request.ChapterId, ct);
        // Learners' review cards take the course, its language and voice from the lesson.
        if (id is not null && lesson.Chapter.CourseId != chapter.CourseId)
            throw new BadRequestException(ErrorMessages.LessonCourseFixed);

        Fill(lesson, request);
        if (id is null)
            db.Lessons.Add(lesson);
        await db.SaveChangesAsync(ct);
        return lesson.Id;
    }

    public async Task DeleteLessonAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        db.Lessons.Remove(await FindLessonAsync(id, ct));
        await SaveDeleteAsync(ErrorMessages.LessonNotFound, ct);
    }

    private static void Fill(Chapter chapter, string title, int orderIndex)
    {
        chapter.Title = title.Trim();
        chapter.OrderIndex = orderIndex;
    }

    private static void Fill(Lesson lesson, UpsertLessonRequest request)
    {
        lesson.ChapterId = request.ChapterId;
        lesson.Title = request.Title.Trim();
        lesson.ContentMarkdown = request.ContentMarkdown ?? string.Empty;
        lesson.VideoUrl = string.IsNullOrWhiteSpace(request.VideoUrl) ? null : request.VideoUrl.Trim();
        lesson.OrderIndex = request.OrderIndex;
    }

    /// <summary>Someone else may delete the same row, or what contains it, at the same time: then it is a 404.</summary>
    private async Task SaveDeleteAsync(string notFoundMessage, CancellationToken ct)
    {
        try
        {
            await db.SaveRetryingDeadlockAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new NotFoundException(notFoundMessage);
        }
    }

    /// <summary>
    /// Saves a course. Only when its new code turns out to be taken (unique invite_code) does it try again with another
    /// one; a taken slug is a 409, and any other error, or running out of tries, goes to the caller.
    /// </summary>
    private async Task SaveCourseRowAsync(Course course, bool hasNewCode, CancellationToken ct)
    {
        for (var tries = 1; ; tries++)
        {
            try
            {
                await db.SaveChangesAsync(ct);
                return;
            }
            catch (DbUpdateConcurrencyException)
            {
                // Courses have no concurrency token, so the row is gone.
                throw new NotFoundException(ErrorMessages.CourseNotFound);
            }
            catch (DbUpdateException)
            {
                if (await SlugExistsAsync(course.Slug, course.Id, ct))
                    throw new ConflictException("Đường dẫn khóa học đã được sử dụng.");
                if (!hasNewCode || tries == MaxInviteCodeTries
                    || !await db.Courses.AnyAsync(c => c.InviteCode == course.InviteCode && c.Id != course.Id, ct))
                    throw;
                course.InviteCode = InviteCode.Generate();
            }
        }
    }

    /// <summary>Null for an empty code: a course without a language.</summary>
    private async Task<Guid?> FindLanguageAsync(string code, CancellationToken ct)
    {
        if (code == "")
            return null;
        var trimmed = code.Trim();
        return await db.Languages.Where(l => l.Code == trimmed).Select(l => (Guid?)l.Id).SingleOrDefaultAsync(ct)
            ?? throw new BadRequestException(ErrorMessages.LanguageNotFound);
    }

    private async Task<Course> FindPrivateCourseAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var course = await FindCourseAsync(id, ct);
        return course.Visibility == CourseVisibility.Private
            ? course
            : throw new ConflictException(ErrorMessages.InviteCodeNeedsPrivate);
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
            ?? throw new NotFoundException(ErrorMessages.ChapterNotFound);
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
