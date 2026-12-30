// LỊCH SỬ THAY ĐỔI
// 2026-12-30: trả thêm serverNow, cùng thời điểm dùng để xét quy tắc
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>One assignment as its learner sees it. Never add which questions were right here: it may still be a secret.</summary>
/// <param name="DueAt">The due time of this learner.</param>
/// <param name="RefusalCode">Why nothing can be submitted now, one of ErrorCodes; null when it can.</param>
/// <param name="ClosesInSeconds">Until the due time cuts off an attempt under way; null when it does not.</param>
/// <param name="AnswersOpenAt">Null when the answers are not hidden, or not any more.</param>
/// <param name="ServerNow">The time by which all of this was worked out, for a browser whose clock may be wrong.</param>
/// <param name="Latest">Null before the first attempt.</param>
public record MyAssignmentResponse(
    Guid Id,
    Guid CourseId,
    string CourseSlug,
    string CourseTitle,
    string Title,
    string? Note,
    int QuestionCount,
    int PassPercent,
    int? TimeLimitMinutes,
    DateTime DueAt,
    bool AllowLate,
    int? MaxAttempts,
    int AttemptCount,
    AssignmentStatus Status,
    string? RefusalCode,
    long? ClosesInSeconds,
    DateTime? AnswersOpenAt,
    DateTime ServerNow,
    MyLatestAttempt? Latest);
