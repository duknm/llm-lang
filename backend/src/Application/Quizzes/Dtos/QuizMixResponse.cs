// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>Copies for a quiz that is being written, in the order to add them. Nothing was saved.</summary>
/// <param name="Picks">In the order of the request.</param>
public record QuizMixResponse(
    IReadOnlyList<QuizMixQuestionResponse> Questions,
    IReadOnlyList<QuizMixPassageResponse> Passages,
    IReadOnlyList<QuizMixPickResponse> Picks);

/// <param name="LessonId">Where it was copied from.</param>
/// <param name="PassageIndex">A position in Passages, as in UpsertQuizRequest.</param>
public record QuizMixQuestionResponse(
    Guid LessonId,
    QuizQuestionType Type,
    string Prompt,
    string? AudioText,
    IReadOnlyList<string> Options,
    IReadOnlyList<string> Answers,
    string? Explanation,
    string? WordText,
    int? PassageIndex);

public record QuizMixPassageResponse(string? Title, string Content, string? Source);

/// <param name="Shortfall">Null when as many were taken as wanted.</param>
public record QuizMixPickResponse(int TakenCount, MixShortfall? Shortfall);
