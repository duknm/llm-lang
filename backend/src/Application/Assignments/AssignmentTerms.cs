// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, mọi quy tắc về hạn nộp, số lần làm và lúc mở đáp án

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;

namespace Llm.Application.Assignments;

/// <summary>What one learner may do with one assignment, and until when. DueAt is the due time of that learner.</summary>
internal record AssignmentTerms(DateTime DueAt, bool AllowLate, int? MaxAttempts, bool ShowAnswersAfterDue)
{
    /// <summary>For a slow network, and for an API that has to wake up first.</summary>
    public const int SubmitGraceMinutes = 2;

    /// <summary>The last moment that counts as in time.</summary>
    private DateTime GraceEndsAt => DueAt.AddMinutes(SubmitGraceMinutes);

    /// <summary>
    /// Why nothing can be submitted now, as one of ErrorCodes; null when it can. After the due time only those who have
    /// submitted nothing: whoever was in time never becomes late, and nobody submits again after reading the answers.
    /// </summary>
    public string? RefusalCode(DateTime now, int submitted) =>
        submitted >= MaxAttempts ? ErrorCodes.AttemptsUsedUp
        : now <= GraceEndsAt || (AllowLate && submitted == 0) ? null
        : ErrorCodes.AssignmentClosed;

    public void EnsureOpen(DateTime now, int submitted)
    {
        if (RefusalCode(now, submitted) is { } code)
            throw new ConflictException(
                code == ErrorCodes.AttemptsUsedUp ? ErrorMessages.AssignmentAttemptsUsedUp : ErrorMessages.AssignmentClosed, code);
    }

    /// <summary>
    /// Whole seconds until the due time ends an attempt that is under way, for a browser whose clock may be wrong.
    /// Null when it does not: the learner may still submit late.
    /// </summary>
    public long? ClosesInSeconds(DateTime now, int submitted) =>
        AllowLate && submitted == 0 ? null : Math.Max(0, (long)(DueAt - now).TotalSeconds);

    /// <param name="submittedAt">Of the latest attempt; null when there is none.</param>
    public AssignmentStatus StatusOf(DateTime? submittedAt, DateTime now) =>
        submittedAt is { } at
            ? at <= GraceEndsAt ? AssignmentStatus.OnTime : AssignmentStatus.Late
            : now <= GraceEndsAt ? AssignmentStatus.Waiting : AssignmentStatus.Overdue;

    /// <summary>
    /// Null when the learner may see the answers now. Not at the due time itself: whoever has attempts left could copy them
    /// and still be in time.
    /// </summary>
    public DateTime? AnswersOpenAt(DateTime now) => ShowAnswersAfterDue && now <= GraceEndsAt ? GraceEndsAt : null;
}
