// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>The attempt that counts. ClientId tells the browser whether the answers it still holds were submitted.</summary>
public record MyLatestAttempt(
    DateTime SubmittedAt, int CorrectCount, int TotalCount, int ScorePercent, bool Passed, Guid? ClientId);
