// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tách thứ tự bài trong khóa (InCourseOrder) để thống kê quiz dùng chung
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: tiến độ chỉ đọc từ LessonProgress; bỏ nhánh "có bài nộp AC" và SolvedProblemIds

using Llm.Application.Abstractions;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Courses;

/// <summary>
/// Lesson order, completion and sequential locking, shared by the course and lesson services.
/// A lesson is completed when the learner has a LessonProgress row for it.
/// </summary>
public static class CourseOutline
{
    public static Task<List<OutlineLesson>> GetLessonsAsync(IAppDbContext db, Guid courseId, CancellationToken ct) =>
        db.Lessons.AsNoTracking()
            .Where(l => l.Chapter.CourseId == courseId)
            .InCourseOrder()
            .Select(l => new OutlineLesson(l.Id, l.ChapterId, l.Title, l.VideoUrl, l.OrderIndex))
            .ToListAsync(ct);

    public static IQueryable<Lesson> InCourseOrder(this IQueryable<Lesson> lessons) =>
        lessons.OrderBy(l => l.Chapter.OrderIndex).ThenBy(l => l.Chapter.Id).ThenBy(l => l.OrderIndex).ThenBy(l => l.Id);

    public static async Task<HashSet<Guid>> GetCompletedLessonIdsAsync(
        IAppDbContext db, Guid? userId, IReadOnlyCollection<Guid> lessonIds, CancellationToken ct)
    {
        if (userId is not { } uid || lessonIds.Count == 0)
            return [];

        var byUser = await GetCompletedLessonIdsByUserAsync(db, [uid], lessonIds, ct);
        return byUser[uid];
    }

    public static Task<HashSet<Guid>> GetCompletedLessonIdsAsync(
        IAppDbContext db, Guid? userId, IReadOnlyList<OutlineLesson> lessons, CancellationToken ct) =>
        GetCompletedLessonIdsAsync(db, userId, lessons.Select(l => l.Id).ToList(), ct);

    /// <summary>
    /// Completed lessons for many users at once, in one query (no query per user).
    /// Every requested user has an entry, possibly empty.
    /// </summary>
    public static async Task<Dictionary<Guid, HashSet<Guid>>> GetCompletedLessonIdsByUserAsync(
        IAppDbContext db,
        IReadOnlyCollection<Guid> userIds,
        IReadOnlyCollection<Guid> lessonIds,
        CancellationToken ct)
    {
        var result = userIds.Distinct().ToDictionary(id => id, _ => new HashSet<Guid>());
        if (result.Count == 0 || lessonIds.Count == 0)
            return result;

        var uids = result.Keys.ToList();
        var completed = await db.LessonProgress.AsNoTracking()
            .Where(p => uids.Contains(p.UserId) && lessonIds.Contains(p.LessonId))
            .Select(p => new { p.UserId, p.LessonId })
            .ToListAsync(ct);
        foreach (var row in completed)
            result[row.UserId].Add(row.LessonId);

        return result;
    }

    /// <summary>With sequential lock, every lesson after the first incomplete one is locked.</summary>
    public static HashSet<Guid> GetLockedLessonIds(IReadOnlyList<OutlineLesson> lessons, IReadOnlySet<Guid> completed)
    {
        var locked = new HashSet<Guid>();
        var previousCompleted = true;
        foreach (var lesson in lessons)
        {
            if (!previousCompleted)
                locked.Add(lesson.Id);
            previousCompleted = previousCompleted && completed.Contains(lesson.Id);
        }
        return locked;
    }

    public static int ProgressPercent(int completed, int total) =>
        total == 0 ? 0 : (int)Math.Round(completed * 100.0 / total, MidpointRounding.AwayFromZero);

    /// <summary>Position (1-based) and neighbours of a lesson in the flat list.</summary>
    public static LessonNeighbours FindNeighbours(IReadOnlyList<OutlineLesson> lessons, Guid lessonId)
    {
        var index = -1;
        for (var i = 0; i < lessons.Count; i++)
        {
            if (lessons[i].Id == lessonId)
            {
                index = i;
                break;
            }
        }

        var prev = index > 0 ? lessons[index - 1] : null;
        var next = index >= 0 && index < lessons.Count - 1 ? lessons[index + 1] : null;
        return new LessonNeighbours(index + 1, lessons.Count, prev, next);
    }
}
