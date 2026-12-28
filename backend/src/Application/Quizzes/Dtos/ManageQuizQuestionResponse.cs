// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm PassageId
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

public record ManageQuizQuestionResponse(
    Guid Id,
    QuizQuestionType Type,
    string Prompt,
    string? AudioText,
    IReadOnlyList<string> Options,
    IReadOnlyList<string> Answers,
    string? Explanation,
    string? WordText,
    Guid? PassageId);
