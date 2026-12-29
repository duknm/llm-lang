// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>ScorePercent, Passed and SubmittedAt are those of the latest attempt.</summary>
public record QuizLearnerItem(
    Guid UserId,
    string DisplayName,
    string Email,
    Guid LatestAttemptId,
    DateTime SubmittedAt,
    int ScorePercent,
    bool Passed,
    int BestScorePercent,
    int AttemptCount);
