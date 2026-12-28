// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm PassageId
// 2026-12-23: ghi chú không trả WordText
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>A question before submitting. Never add the answers, the explanation or the word here.</summary>
public record QuizQuestionResponse(
    Guid Id, QuizQuestionType Type, string Prompt, string? AudioText, IReadOnlyList<string> Options,
    Guid? PassageId);
