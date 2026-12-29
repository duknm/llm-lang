// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, một truy vấn duy nhất cho câu hỏi ai được giao bài nào, hạn nào

using Llm.Application.Abstractions;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Assignments;

/// <summary>One learner who has to do one assignment, with the due time that counts for them.</summary>
internal class AssignedLearner
{
    public required Assignment Assignment { get; init; }
    public required User User { get; init; }
    public required DateTime EnrolledAt { get; init; }
    public required DateTime? OwnDueAt { get; init; }
    public required DateTime DueAt { get; init; }
}

internal static class AssignedLearnerQuery
{
    /// <summary>
    /// Everyone who has to do an assignment: every page and every check starts here. A draft has nobody, and the owner of the
    /// course is never a learner. Whether the course is published is up to the caller: the author sees the class either way.
    /// </summary>
    public static IQueryable<AssignedLearner> AssignedLearners(this IAppDbContext db) =>
        from assignment in db.Assignments.AsNoTracking()
        join enrollment in db.Enrollments on assignment.CourseId equals enrollment.CourseId
        from own in db.AssignmentLearners
            .Where(l => l.AssignmentId == assignment.Id && l.UserId == enrollment.UserId).DefaultIfEmpty()
        where assignment.AssignedAt != null && enrollment.UserId != assignment.Course.OwnerId
            && (assignment.IsForWholeClass
                // Whoever joins after the due time has nothing to do, unless they get a due time of their own. Leaving and
                // joining again also gives a new date: what was submitted before must not disappear.
                ? enrollment.CreatedAt <= assignment.DueAt || own!.DueAt != null
                    || db.QuizAttempts.Any(a => a.UserId == enrollment.UserId && a.Quiz.AssignmentId == assignment.Id)
                : own != null && own.IsAssigned)
        select new AssignedLearner
        {
            Assignment = assignment,
            User = enrollment.User,
            EnrolledAt = enrollment.CreatedAt,
            OwnDueAt = own!.DueAt,
            DueAt = own.DueAt ?? assignment.DueAt,
        };
}
