// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>With an Id the passage is updated in place; without one it is new.</summary>
public record UpsertQuizPassageRequest(Guid? Id, string? Title, string Content, string? Source);
