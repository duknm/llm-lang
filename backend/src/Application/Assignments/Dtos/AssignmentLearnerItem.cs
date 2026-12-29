// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>The attempt, the score and Passed are those of the latest attempt, and null before the first one.</summary>
/// <param name="DueAt">The due time that counts for this learner.</param>
/// <param name="HasOwnDueAt">It was set for them alone.</param>
public record AssignmentLearnerItem(
    Guid UserId,
    string DisplayName,
    string Email,
    DateTime DueAt,
    bool HasOwnDueAt,
    AssignmentStatus Status,
    int AttemptCount,
    Guid? LatestAttemptId,
    DateTime? SubmittedAt,
    int? ScorePercent,
    bool? Passed);
