// LỊCH SỬ THAY ĐỔI
// 2026-12-25: khóa Private chỉ hiện với người đã ghi danh, chủ khóa và Admin; vào khóa bằng mã mời
// 2026-12-23: trả ngôn ngữ và Track của khóa học
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ thông tin bài tập trong danh sách bài học; tiến độ chỉ từ LessonProgress

using System.Linq.Expressions;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Courses;

/// <summary>Course endpoints for learners and guests: reading, plus enrolling for logged-in users.</summary>
public class CourseService(IAppDbContext db, ICurrentUser currentUser)
{
    /// <summary>Projection without per-user progress; progress is added afterwards.</summary>
    internal static readonly Expression<Func<Course, CourseListItem>> ToListItem = c => new CourseListItem
    {
        Id = c.Id,
        OwnerId = c.OwnerId,
        OwnerName = c.Owner.DisplayName,
        Slug = c.Slug,
        Title = c.Title,
        Description = c.Description,
        Level = c.Level,
        ThumbnailUrl = c.ThumbnailUrl,
        LanguageCode = c.Language == null ? null : c.Language.Code,
        LanguageName = c.Language == null ? null : c.Language.Name,
        Track = c.Track,
        Status = c.Status,
        Visibility = c.Visibility,
        OrderIndex = c.OrderIndex,
        ChapterCount = c.Chapters.Count,
        LessonCount = c.Chapters.SelectMany(ch => ch.Lessons).Count(),
        SequentialLock = c.SequentialLock,
    };

    /// <summary>Published courses. Private ones only for who is enrolled, the owner and Admin.</summary>
    public async Task<IReadOnlyList<CourseListItem>> GetPublishedAsync(CancellationToken ct)
    {
        var viewerId = currentUser.Id;
        var isAdmin = currentUser.IsAdmin;
        var isAuthor = currentUser.Role == UserRole.Author;
        var courses = await db.Courses.AsNoTracking()
            .Where(c => c.Status == CourseStatus.Published
                && (c.Visibility == CourseVisibility.Public
                    || isAdmin
                    || (isAuthor && c.OwnerId == viewerId)
                    || db.Enrollments.Any(e => e.UserId == viewerId && e.CourseId == c.Id)))
            .OrderBy(c => c.OrderIndex)
            .Select(ToListItem)
            .ToListAsync(ct);

        if (currentUser.Id is not { } userId || courses.Count == 0)
            return courses;

        var courseIds = courses.Select(c => c.Id).ToList();
        var lessons = await db.Lessons.AsNoTracking()
            .Where(l => courseIds.Contains(l.Chapter.CourseId))
            .Select(l => new { l.Id, l.Chapter.CourseId })
            .ToListAsync(ct);

        var completed = await CourseOutline.GetCompletedLessonIdsAsync(
            db, userId, lessons.Select(l => l.Id).ToList(), ct);
        var completedByCourse = lessons
            .Where(l => completed.Contains(l.Id))
            .GroupBy(l => l.CourseId)
            .ToDictionary(g => g.Key, g => g.Count());

        var enrolled = await db.Enrollments.AsNoTracking()
            .Where(e => e.UserId == userId && courseIds.Contains(e.CourseId))
            .Select(e => e.CourseId)
            .ToListAsync(ct);

        return courses
            .Select(c => WithProgress(c, completedByCourse.GetValueOrDefault(c.Id), enrolled.Contains(c.Id)))
            .ToList();
    }

    public async Task<CourseDetailResponse> GetBySlugAsync(string slug, CancellationToken ct) =>
        await GetDetailAsync(await GetVisibleSummaryAsync(slug, ct), ct);

    /// <summary>
    /// Idempotent: enrolling again keeps the single existing row. A private course needs its code (JoinAsync), so here it
    /// is as unknown as a missing one.
    /// </summary>
    public async Task<EnrollmentResponse> EnrollAsync(string slug, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var course = await GetVisibleSummaryAsync(slug, ct);
        await EnsureEnrolledAsync(userId, course.Id, ErrorMessages.CourseNotFound, ct);
        return new EnrollmentResponse(true);
    }

    /// <summary>
    /// Enrolls with the invite code of a private course; joining again changes nothing. A wrong or replaced code, a draft
    /// and a course that is public by now all give the same error, so that nobody learns which codes exist.
    /// </summary>
    public async Task<JoinCourseResponse> JoinAsync(JoinCourseRequest request, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var code = InviteCode.Normalize(request.Code) ?? throw new NotFoundException(ErrorMessages.InviteCodeInvalid);
        var course = await db.Courses.AsNoTracking()
            .Where(c => c.InviteCode == code && c.Visibility == CourseVisibility.Private && c.Status == CourseStatus.Published)
            .Select(c => new { c.Id, c.Slug })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.InviteCodeInvalid);

        await EnsureEnrolledAsync(userId, course.Id, ErrorMessages.InviteCodeInvalid, ct);
        return new JoinCourseResponse(course.Slug);
    }

    private async Task EnsureEnrolledAsync(Guid userId, Guid courseId, string notFoundMessage, CancellationToken ct)
    {
        if (await IsEnrolledAsync(userId, courseId, ct))
            return;

        db.Enrollments.Add(new Enrollment { UserId = userId, CourseId = courseId });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // A concurrent request inserted the same row first: unique (user_id, course_id).
            if (await IsEnrolledAsync(userId, courseId, ct))
                return;
            if (!await db.Courses.AnyAsync(c => c.Id == courseId, ct))
                throw new NotFoundException(notFoundMessage);
            throw;
        }
    }

    private Task<bool> IsEnrolledAsync(Guid userId, Guid courseId, CancellationToken ct) =>
        db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == courseId, ct);

    /// <summary>
    /// Everyone sees a published public course. A draft is only for its owner and Admin, a private course also for who is
    /// enrolled. Anyone else gets the same 404 as for a course that does not exist.
    /// </summary>
    private async Task<CourseListItem> GetVisibleSummaryAsync(string slug, CancellationToken ct)
    {
        var summary = await db.Courses.AsNoTracking()
            .Where(c => c.Slug == slug)
            .Select(ToListItem)
            .FirstOrDefaultAsync(ct);

        if (summary is not null
            && (currentUser.CanEdit(summary.OwnerId)
                || (summary.Status == CourseStatus.Published
                    && (summary.Visibility == CourseVisibility.Public
                        || (currentUser.Id is { } userId && await IsEnrolledAsync(userId, summary.Id, ct))))))
        {
            return summary;
        }

        throw new NotFoundException(ErrorMessages.CourseNotFound);
    }

    internal async Task<CourseDetailResponse> GetDetailAsync(CourseListItem summary, CancellationToken ct)
    {
        var chapters = await db.Chapters.AsNoTracking()
            .Where(ch => ch.CourseId == summary.Id)
            .OrderBy(ch => ch.OrderIndex).ThenBy(ch => ch.Id)
            .Select(ch => new { ch.Id, ch.Title, ch.OrderIndex })
            .ToListAsync(ct);

        var lessons = await CourseOutline.GetLessonsAsync(db, summary.Id, ct);
        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, currentUser.Id, lessons, ct);
        var locked = summary.SequentialLock && !currentUser.CanEdit(summary.OwnerId)
            ? CourseOutline.GetLockedLessonIds(lessons, completed)
            : [];

        var isEnrolled = currentUser.Id is { } userId && await IsEnrolledAsync(userId, summary.Id, ct);

        var lessonsByChapter = lessons.ToLookup(l => l.ChapterId);
        var chapterResponses = chapters
            .Select(ch => new ChapterResponse(
                ch.Id,
                summary.Id,
                ch.Title,
                ch.OrderIndex,
                lessonsByChapter[ch.Id]
                    .Select(l => new LessonListItem(
                        l.Id, l.ChapterId, l.Title, l.VideoUrl, l.OrderIndex,
                        completed.Contains(l.Id), locked.Contains(l.Id)))
                    .ToList()))
            .ToList();

        return new CourseDetailResponse(WithProgress(summary, completed.Count, isEnrolled), chapterResponses);
    }

    private static CourseListItem WithProgress(CourseListItem course, int completedLessons, bool isEnrolled) =>
        course with
        {
            CompletedLessons = completedLessons,
            ProgressPercent = CourseOutline.ProgressPercent(completedLessons, course.LessonCount),
            IsEnrolled = isEnrolled,
        };
}
