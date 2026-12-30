// LỊCH SỬ THAY ĐỔI
// 2026-12-30: trả thêm serverNow, cùng thời điểm dùng để xét quy tắc
// 2026-12-29: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Assignments;

/// <summary>
/// Homework for the learner who has to do it. Anything that is not theirs, a draft, or in a course that is not published is
/// a 404. It never touches the progress in the course.
/// </summary>
public class AssignmentService(IAppDbContext db, ICurrentUser user, QuizService quizzes, TimeProvider clock)
{
    private record Row(
        Guid Id, Guid CourseId, string CourseSlug, string CourseTitle, string Title, string? Note,
        int QuestionCount, int PassPercent, int? TimeLimitMinutes,
        DateTime DueAt, bool AllowLate, int? MaxAttempts, bool ShowAnswersAfterDue, int AttemptCount, MyLatestAttempt? Latest)
    {
        public AssignmentTerms Terms => new(DueAt, AllowLate, MaxAttempts, ShowAnswersAfterDue);
    }

    /// <summary>Everything the caller has to do or has done, in all courses, by due time.</summary>
    public async Task<IReadOnlyList<MyAssignmentResponse>> ListAsync(CancellationToken ct)
    {
        var rows = await Rows(UserId()).ToListAsync(ct);
        var now = Now();
        return rows.OrderBy(r => r.DueAt).ThenBy(r => r.Id).Select(r => ToResponse(r, now)).ToList();
    }

    public async Task<MyAssignmentResponse> GetAsync(Guid id, CancellationToken ct) => ToResponse(await RequireAsync(id, ct), Now());

    /// <summary>Only while the caller can still submit.</summary>
    public async Task<QuizResponse> GetQuizAsync(Guid id, CancellationToken ct)
    {
        var row = await RequireAsync(id, ct);
        row.Terms.EnsureOpen(Now(), row.AttemptCount);
        return await quizzes.ReadAsync(QuizOwner.Assignment(id), ct);
    }

    public async Task<QuizAttemptResponse> SubmitAsync(Guid id, SubmitQuizRequest request, CancellationToken ct)
    {
        // Before anything that takes time.
        var now = Now();
        var row = await RequireAsync(id, ct);
        return await quizzes.GradeAsync(QuizOwner.Assignment(id), UserId(), request, now, row.Terms, null, ct);
    }

    /// <summary>The latest attempt, also after the due time.</summary>
    public async Task<MyAssignmentResultResponse> GetResultAsync(Guid id, CancellationToken ct)
    {
        var userId = UserId();
        var row = await RequireAsync(id, ct);
        var latest = QuizResults.LatestOnly(
            db, db.QuizAttempts.AsNoTracking().Where(a => a.Quiz.AssignmentId == id && a.UserId == userId));
        var attempt = await latest.Select(QuizResults.ToAttemptItem).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.AttemptNotFound);
        var language = await db.Courses.Where(c => c.Id == row.CourseId)
            .Select(c => c.Language == null ? null : LanguageResponse.From(c.Language)).SingleOrDefaultAsync(ct);

        var now = Now();
        var answersOpenAt = row.Terms.AnswersOpenAt(now);
        var (answers, passages) = answersOpenAt is null ? await QuizResults.ReadAnswersAsync(db, attempt, ct) : ([], []);
        return new MyAssignmentResultResponse(language, attempt with { IsLatest = true }, answers, passages, answersOpenAt, now);
    }

    private async Task<Row> RequireAsync(Guid id, CancellationToken ct) =>
        await Rows(UserId(), id).SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.AssignmentNotFound);

    private IQueryable<Row> Rows(Guid userId, Guid? id = null) =>
        from x in db.AssignedLearners()
        where x.User.Id == userId && x.Assignment.Course.Status == CourseStatus.Published && (id == null || x.Assignment.Id == id)
        select new Row(
            x.Assignment.Id, x.Assignment.CourseId, x.Assignment.Course.Slug, x.Assignment.Course.Title,
            x.Assignment.Title, x.Assignment.Note,
            x.Assignment.Quiz!.Questions.Count, x.Assignment.Quiz.PassPercent, x.Assignment.Quiz.TimeLimitMinutes,
            x.DueAt, x.Assignment.AllowLate, x.Assignment.MaxAttempts, x.Assignment.ShowAnswersAfterDue,
            db.QuizAttempts.Count(a => a.QuizId == x.Assignment.Quiz.Id && a.UserId == userId),
            // The same order as QuizResults.LatestOnly.
            db.QuizAttempts.Where(a => a.QuizId == x.Assignment.Quiz.Id && a.UserId == userId)
                .OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id)
                .Select(a => new MyLatestAttempt(
                    a.CreatedAt, a.CorrectCount, a.TotalCount, a.CorrectCount * 100 / a.TotalCount, a.Passed, a.ClientId))
                .FirstOrDefault());

    private static MyAssignmentResponse ToResponse(Row row, DateTime now)
    {
        var terms = row.Terms;
        return new MyAssignmentResponse(
            row.Id, row.CourseId, row.CourseSlug, row.CourseTitle, row.Title, row.Note,
            row.QuestionCount, row.PassPercent, row.TimeLimitMinutes, row.DueAt, row.AllowLate, row.MaxAttempts, row.AttemptCount,
            terms.StatusOf(row.Latest?.SubmittedAt, now), terms.RefusalCode(now, row.AttemptCount),
            terms.ClosesInSeconds(now, row.AttemptCount), terms.AnswersOpenAt(now), now, row.Latest);
    }

    private Guid UserId() => user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

    private DateTime Now() => clock.GetUtcNow().UtcDateTime;
}
