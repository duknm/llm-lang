// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Dtos;

/// <param name="Types">Null for every type. A passage counts only when all of its questions are of these types.</param>
/// <param name="ExceptLessonId">The lesson whose quiz is being edited.</param>
/// <param name="PassageRoom">How many more passages fit into the quiz.</param>
/// <param name="Avoid">What the quiz already has, and what the author does not want again.</param>
public record QuizMixRequest(
    IReadOnlyList<QuizMixPick>? Picks,
    IReadOnlyList<QuizQuestionType>? Types,
    bool PrefersMissed,
    bool IsShuffled,
    Guid? ExceptLessonId,
    int PassageRoom,
    QuizMixAvoid? Avoid);

/// <summary>Either a chapter or one lesson.</summary>
public record QuizMixPick(Guid? ChapterId, Guid? LessonId, int Count);

/// <summary>
/// Of questions that are still being written, so everything can be missing. PassageIndex is a position in Passages.
/// </summary>
public record QuizMixAvoid(IReadOnlyList<QuizMixAvoidQuestion>? Questions, IReadOnlyList<QuizMixAvoidPassage>? Passages);

public record QuizMixAvoidQuestion(
    QuizQuestionType? Type,
    string? Prompt,
    string? AudioText,
    IReadOnlyList<string?>? Options,
    IReadOnlyList<string?>? Answers,
    int? PassageIndex);

public record QuizMixAvoidPassage(string? Title, string? Content);
