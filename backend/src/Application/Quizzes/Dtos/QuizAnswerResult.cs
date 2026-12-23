// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

public record QuizAnswerResult(
    Guid QuestionId, bool IsCorrect, IReadOnlyList<string> CorrectAnswers, string? Explanation);
