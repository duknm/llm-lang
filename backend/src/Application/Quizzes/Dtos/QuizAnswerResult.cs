// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm GivenAnswer
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>GivenAnswer is the one that was graded: with a repeated ClientId, the page may hold a newer one.</summary>
public record QuizAnswerResult(
    Guid QuestionId, bool IsCorrect, IReadOnlyList<string> CorrectAnswers, string? Explanation, string GivenAnswer);
