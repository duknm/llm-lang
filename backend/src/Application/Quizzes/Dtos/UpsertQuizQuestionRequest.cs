// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>With an Id the question is updated in place; without one it is new.</summary>
public record UpsertQuizQuestionRequest(
    Guid? Id,
    QuizQuestionType? Type,
    string Prompt,
    string? AudioText,
    IReadOnlyList<string>? Options,
    IReadOnlyList<string>? Answers,
    string? Explanation,
    string? WordText = null);
