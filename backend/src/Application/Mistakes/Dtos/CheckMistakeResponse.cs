// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

namespace Llm.Application.Mistakes.Dtos;

/// <summary>GivenAnswer is the one that was graded. HasLeft: the question is not in the book any more.</summary>
public record CheckMistakeResponse(
    bool IsCorrect, string GivenAnswer, IReadOnlyList<string> CorrectAnswers, string? Explanation,
    int RightCount, DateTime? RetryAt, bool HasLeft, DateTime ServerNow);
