// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>One assignment with how its learners are doing, by the latest attempt of each.</summary>
/// <param name="AssignedAt">Null for a draft, which has no learners yet.</param>
/// <param name="AverageScorePercent">Null before the first attempt.</param>
/// <param name="LearnersWithAttempts">Everyone whose attempts are lost by deleting it, also those who see it no more.</param>
public record AssignmentItem(
    Guid Id,
    string Title,
    DateTime DueAt,
    DateTime? AssignedAt,
    bool IsForWholeClass,
    int QuestionCount,
    int? TimeLimitMinutes,
    int LearnerCount,
    int SubmittedLearners,
    int LateLearners,
    int OverdueLearners,
    int? AverageScorePercent,
    int LearnersWithAttempts);
