using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses;
using CodeForge.Application.Lessons.Dtos;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Lessons;

/// <summary>Lesson reading and manual completion. Callers must be logged in.</summary>
public class LessonService(IAppDbContext db, ICurrentUser currentUser)
{
    public async Task<LessonDetailResponse> GetAsync(Guid id, CancellationToken ct)
    {
        var userId = RequireUserId();
        var lesson = await db.Lessons.AsNoTracking()
            .Where(l => l.Id == id)
            .Select(l => new
            {
                l.Id,
                l.ChapterId,
                ChapterTitle = l.Chapter.Title,
                l.Chapter.CourseId,
                CourseSlug = l.Chapter.Course.Slug,
                CourseTitle = l.Chapter.Course.Title,
                CourseStatus = l.Chapter.Course.Status,
                CourseOwnerId = l.Chapter.Course.OwnerId,
                l.Chapter.Course.SequentialLock,
                l.Title,
                l.ContentMarkdown,
                l.VideoUrl,
                l.ProblemId,
                ProblemCode = l.Problem != null ? l.Problem.Code : null,
                ProblemTitle = l.Problem != null ? l.Problem.Title : null,
                l.OrderIndex,
            })
            .FirstOrDefaultAsync(ct);

        var canEdit = lesson is not null && currentUser.CanEdit(lesson.CourseOwnerId);
        if (lesson is null || (lesson.CourseStatus != CourseStatus.Published && !canEdit))
            throw new NotFoundException(ErrorMessages.LessonNotFound);
        if (!canEdit && !await db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == lesson.CourseId, ct))
            throw new ForbiddenException(ErrorMessages.CourseNotEnrolled);

        var outline = await CourseOutline.GetLessonsAsync(db, lesson.CourseId, ct);
        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, outline, ct);
        var neighbours = CourseOutline.FindNeighbours(outline, lesson.Id);

        if (lesson.SequentialLock && !canEdit)
            EnsureUnlocked(outline, neighbours.Position, completed);

        return new LessonDetailResponse
        {
            Id = lesson.Id,
            ChapterId = lesson.ChapterId,
            CourseId = lesson.CourseId,
            CourseSlug = lesson.CourseSlug,
            CourseTitle = lesson.CourseTitle,
            ChapterTitle = lesson.ChapterTitle,
            Title = lesson.Title,
            ContentMarkdown = lesson.ContentMarkdown,
            VideoUrl = lesson.VideoUrl,
            ProblemId = lesson.ProblemId,
            ProblemCode = lesson.ProblemCode,
            ProblemTitle = lesson.ProblemTitle,
            OrderIndex = lesson.OrderIndex,
            IsCompleted = completed.Contains(lesson.Id),
            LessonPosition = neighbours.Position,
            TotalCourseLessons = neighbours.Total,
            PrevLessonId = neighbours.Previous?.Id,
            PrevLessonTitle = neighbours.Previous?.Title,
            NextLessonId = neighbours.Next?.Id,
            NextLessonTitle = neighbours.Next?.Title,
        };
    }

    /// <summary>
    /// A lesson with a problem is completed only by an AC submission, so nothing is written here:
    /// the response just reports whether it is already completed. Other lessons get a LessonProgress row.
    /// </summary>
    public async Task<CompleteLessonResponse> CompleteAsync(Guid id, CancellationToken ct)
    {
        var userId = RequireUserId();
        var lesson = await db.Lessons.AsNoTracking()
            .Where(l => l.Id == id)
            .Select(l => new
            {
                l.Id, l.ProblemId, l.Chapter.CourseId, l.Chapter.Course.Status, l.Chapter.Course.OwnerId,
                l.Chapter.Course.SequentialLock,
            })
            .FirstOrDefaultAsync(ct);

        var canEdit = lesson is not null && currentUser.CanEdit(lesson.OwnerId);
        if (lesson is null || (lesson.Status != CourseStatus.Published && !canEdit))
            throw new NotFoundException(ErrorMessages.LessonNotFound);
        if (!canEdit && !await db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == lesson.CourseId, ct))
            throw new ForbiddenException(ErrorMessages.CourseNotEnrolled);

        if (lesson.SequentialLock && !canEdit)
        {
            var outline = await CourseOutline.GetLessonsAsync(db, lesson.CourseId, ct);
            var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, outline, ct);
            var position = CourseOutline.FindNeighbours(outline, lesson.Id).Position;
            EnsureUnlocked(outline, position, completed);
            if (completed.Contains(lesson.Id))
                return new CompleteLessonResponse(true);
            if (lesson.ProblemId.HasValue)
                return new CompleteLessonResponse(false);
        }

        if (lesson.ProblemId is { } problemId)
        {
            var solved = await CourseOutline.SolvedProblemIds(db, userId).AnyAsync(p => p == problemId, ct);
            return new CompleteLessonResponse(solved);
        }

        var exists = await db.LessonProgress.AnyAsync(p => p.UserId == userId && p.LessonId == id, ct);
        if (!exists)
        {
            db.LessonProgress.Add(new LessonProgress { UserId = userId, LessonId = id });
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // A concurrent request (double click) inserted the same row first: unique (user_id, lesson_id).
            }
        }

        return new CompleteLessonResponse(true);
    }

    private static void EnsureUnlocked(IReadOnlyList<OutlineLesson> outline, int position, IReadOnlySet<Guid> completed)
    {
        var blockedBy = outline.Take(position - 1).FirstOrDefault(lesson => !completed.Contains(lesson.Id));
        if (blockedBy is not null)
            throw new ForbiddenException(string.Format(ErrorMessages.LessonLockedFormat, blockedBy.Title));
    }

    private Guid RequireUserId() =>
        currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
}
