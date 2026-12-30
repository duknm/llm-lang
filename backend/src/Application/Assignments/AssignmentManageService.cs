// LỊCH SỬ THAY ĐỔI
// 2026-12-30: cấp Id của người được chọn theo thứ tự cố định, tránh deadlock
// 2026-12-29: tạo file

using System.Data.Common;
using Llm.Application.Abstractions;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Quizzes;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Assignments;

/// <summary>
/// Giving homework and following it, for the course owner and Admin. Its questions are edited with QuizManageService.
/// The two methods that read results run a fixed number of queries, whatever the number of learners or assignments.
/// </summary>
public class AssignmentManageService(IAppDbContext db, ICurrentUser user, TimeProvider clock)
{
    /// <summary>A year too far is a slip of the finger.</summary>
    public const int MaxDaysAhead = 366;

    /// <summary>The learners of one assignment whose latest attempt had this number of questions; null is those without any.</summary>
    private record StatsRow(
        Guid AssignmentId, int? TotalCount, int Learners, int Late, int Overdue, int CorrectSum, int LowestCorrect, int HighestCorrect,
        int Passed);

    public async Task<IReadOnlyList<AssignmentItem>> ListAsync(Guid courseId, CancellationToken ct)
    {
        await RequireCourseOwnerIdAsync(courseId, ct);
        var assignments = await db.Assignments.AsNoTracking()
            .Where(a => a.CourseId == courseId)
            .OrderBy(a => a.DueAt).ThenBy(a => a.Id)
            .Select(a => new
            {
                a.Id, a.Title, a.DueAt, a.AssignedAt, a.IsForWholeClass,
                QuestionCount = a.Quiz == null ? 0 : a.Quiz.Questions.Count,
                TimeLimitMinutes = a.Quiz == null ? null : a.Quiz.TimeLimitMinutes,
                LearnersWithAttempts = db.QuizAttempts.Where(t => t.Quiz.AssignmentId == a.Id).Select(t => t.UserId).Distinct().Count(),
            })
            .ToListAsync(ct);
        var stats = (await GetStatsAsync(db.AssignedLearners().Where(x => x.Assignment.CourseId == courseId), ct))
            .ToLookup(s => s.AssignmentId);
        return assignments.Select(a =>
            {
                var rows = stats[a.Id].ToList();
                var scores = ToScores(rows);
                return new AssignmentItem(
                    a.Id, a.Title, a.DueAt, a.AssignedAt, a.IsForWholeClass, a.QuestionCount, a.TimeLimitMinutes,
                    rows.Sum(r => r.Learners), scores.Sum(s => s.Attempts), rows.Sum(r => r.Late), rows.Sum(r => r.Overdue),
                    QuizResults.AveragePercent(scores), a.LearnersWithAttempts);
            })
            .ToList();
    }

    public async Task<AssignmentResponse> GetAsync(Guid id, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        return await ReadAsync(id, ct);
    }

    /// <summary>With a lesson: copies its quiz and gives the assignment at once. Without: a draft.</summary>
    public async Task<AssignmentResponse> CreateAsync(Guid courseId, UpsertAssignmentRequest request, CancellationToken ct)
    {
        var ownerId = await RequireCourseOwnerIdAsync(courseId, ct);
        var assignment = new Assignment { CourseId = courseId };
        Fill(assignment, request);
        await SetLearnersAsync(assignment, [], request, ownerId, ct);
        db.Assignments.Add(assignment);
        if (request.SourceLessonId is { } lessonId)
        {
            var copy = await QuizManageService.ReadCopyAsync(db, courseId, lessonId, ct)
                ?? throw new NotFoundException(ErrorMessages.QuizNotFound);
            QuizManageService.Apply(db, db.Quizzes.Add(new Quiz { AssignmentId = assignment.Id }).Entity, [], copy);
            assignment.AssignedAt = Now();
        }
        await SaveAsync(db.Courses.Where(c => c.Id == courseId), ErrorMessages.CourseNotFound, ct);
        return await ReadAsync(assignment.Id, ct) with { Version = assignment.Version };
    }

    /// <summary>Learners taken off the list keep their attempts: these show again when they are put back.</summary>
    public async Task<AssignmentResponse> UpdateAsync(Guid id, UpsertAssignmentRequest request, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        // The learners before the version: whatever is saved between the two reads then shows as another version.
        var rows = await db.AssignmentLearners.Where(l => l.AssignmentId == id).ToListAsync(ct);
        var assignment = await FindAsync(id, ct);
        if (assignment.Version != request.Version)
            throw new ConflictException(ErrorMessages.AssignmentEditConflict);
        Fill(assignment, request);
        var ownerId = await db.Courses.Where(c => c.Id == assignment.CourseId).Select(c => c.OwnerId).SingleOrDefaultAsync(ct);
        await SetLearnersAsync(assignment, rows, request, ownerId, ct);
        await SaveAsync(db.Assignments.Where(a => a.Id == id), ErrorMessages.AssignmentNotFound, ct);
        // Not the version of a later save by someone else, which this page does not know.
        return await ReadAsync(id, ct) with { Version = assignment.Version };
    }

    /// <summary>Gives a draft to its learners. Doing it again changes nothing, so a lost answer can be tried again.</summary>
    public async Task<AssignmentResponse> AssignAsync(Guid id, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        var assignment = await FindAsync(id, ct);
        if (assignment.AssignedAt is null)
        {
            if (!await db.QuizQuestions.AnyAsync(q => q.Quiz.AssignmentId == id, ct))
                throw new BadRequestException(ErrorMessages.AssignmentQuizNotFound);
            EnsureAhead(assignment.DueAt);
            if (!assignment.IsForWholeClass
                && !await db.AssignmentLearners.AnyAsync(
                    l => l.AssignmentId == id && l.IsAssigned
                        && db.Enrollments.Any(e => e.CourseId == assignment.CourseId && e.UserId == l.UserId), ct))
                throw new BadRequestException(ErrorMessages.AssignmentNeedsLearner);

            assignment.AssignedAt = Now();
            assignment.Version++;
            try
            {
                await SaveAsync(db.Assignments.Where(a => a.Id == id), ErrorMessages.AssignmentNotFound, ct);
            }
            // Pressed twice: the other request was faster.
            catch (ConflictException)
            {
                if (!await db.Assignments.AnyAsync(a => a.Id == id && a.AssignedAt != null, ct))
                    throw;
            }
        }
        return await ReadAsync(id, ct);
    }

    /// <summary>Also deletes its questions and everything that was submitted.</summary>
    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        db.Assignments.Remove(await FindAsync(id, ct));
        await SaveAsync(db.Assignments.Where(a => a.Id == id), ErrorMessages.AssignmentNotFound, ct);
    }

    /// <summary>
    /// Gives one learner a due time of their own, or takes it back (null). Not a new version of the assignment: a form that
    /// is open elsewhere can still be saved.
    /// </summary>
    public async Task SetDueAsync(Guid id, Guid userId, DateTimeOffset? dueAt, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        var due = dueAt?.UtcDateTime;
        if (due is { } newDue)
            EnsureAhead(newDue);
        for (var isRetry = false; ; isRetry = true)
        {
            var assignment = await db.Assignments.AsNoTracking()
                .Where(a => a.Id == id && a.Course.OwnerId != userId
                    && db.Enrollments.Any(e => e.CourseId == a.CourseId && e.UserId == userId))
                .Select(a => new { a.IsForWholeClass })
                .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LearnerNotFound);
            var row = await db.AssignmentLearners.SingleOrDefaultAsync(l => l.AssignmentId == id && l.UserId == userId, ct);
            if (!assignment.IsForWholeClass && row is not { IsAssigned: true })
                throw new NotFoundException(ErrorMessages.LearnerNotFound);
            if (row is null)
            {
                if (due is null)
                    return;
                row = db.AssignmentLearners.Add(new AssignmentLearner { AssignmentId = id, UserId = userId }).Entity;
            }
            row.DueAt = due;

            try
            {
                await db.SavePartAsync(
                    db.Assignments.Where(a => a.Id == id), ErrorMessages.AssignmentNotFound, ErrorMessages.AssignmentEditConflict, ct);
                return;
            }
            // Someone else added the row first: unique (assignment_id, user_id).
            catch (DbUpdateException error) when (!isRetry)
            {
                foreach (var entry in error.Entries)
                    entry.State = EntityState.Detached;
            }
        }
    }

    public async Task<AssignmentResultsResponse> GetResultsAsync(Guid id, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, id, ct);
        var assignment = await db.Assignments.AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new
            {
                a.CourseId, a.Course.OwnerId, a.AllowLate, a.MaxAttempts, a.ShowAnswersAfterDue,
                IsOpenToClass = a.IsForWholeClass && a.AssignedAt != null,
                QuizId = a.Quiz == null ? (Guid?)null : a.Quiz.Id,
                Language = a.Course.Language == null ? null : LanguageResponse.From(a.Course.Language),
            })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.AssignmentNotFound);

        var assigned = db.AssignedLearners().Where(x => x.Assignment.Id == id);
        var stats = await GetStatsAsync(assigned, ct);
        var scores = ToScores(stats);
        var latest = LatestAttempts();
        var learners = await (
                from x in assigned
                from a in latest.Where(a => a.Quiz.AssignmentId == id && a.UserId == x.User.Id).DefaultIfEmpty()
                orderby x.EnrolledAt, x.User.Id
                select new
                {
                    x.User.Id, x.User.DisplayName, x.User.Email, x.DueAt, x.OwnDueAt,
                    AttemptCount = db.QuizAttempts.Count(b => b.Quiz.AssignmentId == id && b.UserId == x.User.Id),
                    AttemptId = (Guid?)a!.Id,
                    SubmittedAt = (DateTime?)a.CreatedAt,
                    ScorePercent = (int?)(a.CorrectCount * 100 / a.TotalCount),
                    Passed = (bool?)a.Passed,
                })
            .Take(CourseProgressService.MaxLearners)
            .ToListAsync(ct);
        var joinedAfterDue = assignment.IsOpenToClass
            ? await db.Enrollments.AsNoTracking()
                .Where(e => e.CourseId == assignment.CourseId && e.UserId != assignment.OwnerId
                    && !assigned.Any(x => x.User.Id == e.UserId))
                .OrderBy(e => e.CreatedAt).ThenBy(e => e.UserId)
                .Take(CourseProgressService.MaxLearners)
                .Select(e => new LearnerRef(e.UserId, e.User.DisplayName, e.User.Email))
                .ToListAsync(ct)
            : [];
        var (questions, passages) = assignment.QuizId is { } quizId
            ? await QuizResults.GetQuestionStatsAsync(
                db, quizId, latest.Where(a => a.QuizId == quizId && assigned.Any(x => x.User.Id == a.UserId)), ct)
            : ([], []);

        var now = Now();
        return new AssignmentResultsResponse(
            assignment.Language,
            stats.Sum(s => s.Learners),
            scores.Sum(s => s.Attempts),
            stats.Sum(s => s.Late),
            stats.Sum(s => s.Overdue),
            scores.Sum(s => s.Passed),
            QuizResults.AveragePercent(scores),
            scores.Max(s => (int?)QuizGrading.ScorePercent(s.HighestCorrect, s.TotalCount)),
            scores.Min(s => (int?)QuizGrading.ScorePercent(s.LowestCorrect, s.TotalCount)),
            learners.Select(l => new AssignmentLearnerItem(
                    l.Id, l.DisplayName, l.Email, l.DueAt, l.OwnDueAt is not null,
                    new AssignmentTerms(l.DueAt, assignment.AllowLate, assignment.MaxAttempts, assignment.ShowAnswersAfterDue)
                        .StatusOf(l.SubmittedAt, now),
                    l.AttemptCount, l.AttemptId, l.SubmittedAt, l.ScorePercent, l.Passed))
                .OrderBy(l => Array.IndexOf(StatusOrder, l.Status))
                .ToList(),
            joinedAfterDue,
            questions,
            passages);
    }

    private static readonly AssignmentStatus[] StatusOrder =
        [AssignmentStatus.Overdue, AssignmentStatus.Waiting, AssignmentStatus.Late, AssignmentStatus.OnTime];

    private IQueryable<QuizAttempt> LatestAttempts() => QuizResults.LatestOnly(db, db.QuizAttempts.AsNoTracking());

    /// <summary>Late and Overdue follow AssignmentTerms.StatusOf, here in the database.</summary>
    private Task<List<StatsRow>> GetStatsAsync(IQueryable<AssignedLearner> assigned, CancellationToken ct)
    {
        var now = Now();
        var latest = LatestAttempts();
        return (
                from x in assigned
                from a in latest.Where(a => a.Quiz.AssignmentId == x.Assignment.Id && a.UserId == x.User.Id).DefaultIfEmpty()
                select new
                {
                    AssignmentId = x.Assignment.Id,
                    GraceEndsAt = x.DueAt.AddMinutes(AssignmentTerms.SubmitGraceMinutes),
                    SubmittedAt = (DateTime?)a!.CreatedAt,
                    TotalCount = (int?)a.TotalCount,
                    CorrectCount = (int?)a.CorrectCount ?? 0,
                    Passed = (bool?)a.Passed ?? false,
                })
            .GroupBy(x => new { x.AssignmentId, x.TotalCount })
            .Select(g => new StatsRow(
                g.Key.AssignmentId, g.Key.TotalCount, g.Count(),
                g.Count(x => x.SubmittedAt > x.GraceEndsAt),
                g.Count(x => x.SubmittedAt == null && now > x.GraceEndsAt),
                g.Sum(x => x.CorrectCount), g.Min(x => x.CorrectCount), g.Max(x => x.CorrectCount), g.Count(x => x.Passed)))
            .ToListAsync(ct);
    }

    private static List<QuizResults.ScoreRow> ToScores(IEnumerable<StatsRow> rows) =>
        rows.Where(r => r.TotalCount is not null)
            .Select(r => new QuizResults.ScoreRow(
                r.AssignmentId, r.TotalCount!.Value, r.Learners, r.CorrectSum, r.LowestCorrect, r.HighestCorrect, r.Passed, default))
            .ToList();

    private void Fill(Assignment assignment, UpsertAssignmentRequest request)
    {
        var dueAt = request.DueAt!.Value.UtcDateTime; // Checked by the validator.
        if (dueAt != assignment.DueAt)
            EnsureAhead(dueAt);
        assignment.Title = request.Title.Trim();
        assignment.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        assignment.DueAt = dueAt;
        assignment.MaxAttempts = request.MaxAttempts;
        assignment.AllowLate = request.AllowLate;
        assignment.ShowAnswersAfterDue = request.ShowAnswersAfterDue;
        assignment.IsForWholeClass = request.IsForWholeClass;
        assignment.Version++;
    }

    /// <summary>
    /// Choosing people never touches those who have left the class: the form does not show them, and they get the
    /// assignment back when they join again. For the whole class every row stays as it is.
    /// </summary>
    private async Task SetLearnersAsync(
        Assignment assignment, List<AssignmentLearner> rows, UpsertAssignmentRequest request, Guid ownerId, CancellationToken ct)
    {
        if (request.IsForWholeClass)
            return;
        var classIds = (await db.Enrollments.Where(e => e.CourseId == assignment.CourseId && e.UserId != ownerId)
            .Select(e => e.UserId).ToListAsync(ct)).ToHashSet();
        var chosen = request.LearnerIds!.ToHashSet();
        if (!chosen.IsSubsetOf(classIds))
            throw new BadRequestException(ErrorMessages.AssignmentLearnerUnknown);

        foreach (var row in rows.Where(r => classIds.Contains(r.UserId)))
            row.IsAssigned = chosen.Contains(row.UserId);
        // EF inserts in Id order. The same order for the same people, or requests at the same moment could deadlock.
        var now = clock.GetUtcNow();
        db.AssignmentLearners.AddRange(chosen.Except(rows.Select(r => r.UserId)).Order().Select((userId, index) => new AssignmentLearner
        {
            Id = Guid.CreateVersion7(now.AddMilliseconds(index)), AssignmentId = assignment.Id, UserId = userId, IsAssigned = true,
        }));
    }

    private void EnsureAhead(DateTime dueAt)
    {
        var now = Now();
        if (dueAt <= now)
            throw new BadRequestException(ErrorMessages.AssignmentDueInPast);
        if (dueAt > now.AddDays(MaxDaysAhead))
            throw new BadRequestException(string.Format(ErrorMessages.AssignmentDueTooFarFormat, MaxDaysAhead));
    }

    private async Task<Guid> RequireCourseOwnerIdAsync(Guid courseId, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Courses.Where(c => c.Id == courseId).Select(c => (Guid?)c.OwnerId).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(ownerId);
        return ownerId;
    }

    private async Task<Assignment> FindAsync(Guid id, CancellationToken ct) =>
        await db.Assignments.SingleOrDefaultAsync(a => a.Id == id, ct) ?? throw new NotFoundException(ErrorMessages.AssignmentNotFound);

    private async Task<AssignmentResponse> ReadAsync(Guid id, CancellationToken ct) =>
        await db.Assignments.AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new AssignmentResponse(
                a.Id, a.CourseId, a.Title, a.Note, a.DueAt, a.MaxAttempts, a.AllowLate, a.ShowAnswersAfterDue, a.IsForWholeClass,
                a.Learners
                    .Where(l => !a.IsForWholeClass && l.IsAssigned && l.UserId != a.Course.OwnerId
                        && db.Enrollments.Any(e => e.CourseId == a.CourseId && e.UserId == l.UserId))
                    .Select(l => l.UserId).ToList(),
                a.AssignedAt, a.Version,
                a.Quiz == null ? 0 : a.Quiz.Questions.Count,
                a.Quiz == null ? null : a.Quiz.PassPercent,
                a.Quiz == null ? null : a.Quiz.TimeLimitMinutes,
                db.QuizAttempts.Where(t => t.Quiz.AssignmentId == a.Id).Select(t => t.UserId).Distinct().Count()))
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.AssignmentNotFound);

    private async Task SaveAsync<T>(IQueryable<T> parent, string notFoundMessage, CancellationToken ct)
    {
        try
        {
            await db.SavePartAsync(parent, notFoundMessage, ErrorMessages.AssignmentEditConflict, ct);
        }
        // Someone else gave one of the learners a due time (unique), or the account of one was deleted (foreign key).
        catch (DbUpdateException error) when (error.GetBaseException() is DbException { SqlState: "23505" or "23503" })
        {
            throw new ConflictException(ErrorMessages.AssignmentEditConflict);
        }
    }

    private DateTime Now() => clock.GetUtcNow().UtcDateTime;
}
