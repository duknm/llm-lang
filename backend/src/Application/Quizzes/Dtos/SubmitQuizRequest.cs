// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>Must contain every question of the quiz; a question left blank has an empty answer.</summary>
public record SubmitQuizRequest(IReadOnlyList<SubmitQuizAnswer> Answers);
