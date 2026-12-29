// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// One question as it is now. Counts only the answers to this very prompt: those given before it was changed say nothing
/// about it. WrongLearners includes BlankLearners.
/// </summary>
/// <param name="WrongPercent">Null when nobody has answered.</param>
/// <param name="Options">Every option with who chose it; empty for TypedAnswer.</param>
/// <param name="UnmatchedLearners">Chose an option that is not there any more; 0 for TypedAnswer.</param>
/// <param name="WrongAnswers">For TypedAnswer: the most common ones, without blank ones.</param>
/// <param name="HasEditedAnswers">Someone answered before the question was saved last, so it may have been graded differently.</param>
public record QuestionStatsItem(
    Guid Id,
    QuizQuestionType Type,
    string Prompt,
    IReadOnlyList<string> Answers,
    string? Explanation,
    string? AudioText,
    string? WordText,
    Guid? PassageId,
    int AnsweredLearners,
    int WrongLearners,
    int BlankLearners,
    int? WrongPercent,
    IReadOnlyList<AnswerCountItem> Options,
    int UnmatchedLearners,
    IReadOnlyList<AnswerCountItem> WrongAnswers,
    bool HasEditedAnswers);
