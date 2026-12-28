// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm PassageIndex
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>
/// With an Id the question is updated in place; without one it is new.
/// PassageIndex is a position in UpsertQuizRequest.Passages, because a new passage has no id yet.
/// </summary>
public record UpsertQuizQuestionRequest(
    Guid? Id,
    QuizQuestionType? Type,
    string Prompt,
    string? AudioText,
    IReadOnlyList<string>? Options,
    IReadOnlyList<string>? Answers,
    string? Explanation,
    string? WordText = null,
    int? PassageIndex = null);
