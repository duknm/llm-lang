// LỊCH SỬ THAY ĐỔI
// 2026-12-30: sửa chú thích vì có thêm loại câu số
// 2026-12-29: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// One question as it is now. Counts only the answers to this very prompt: those given before it was changed say nothing
/// about it. WrongLearners includes BlankLearners.
/// </summary>
/// <param name="WrongPercent">Null when nobody has answered.</param>
/// <param name="Options">Every option with who chose it; empty for the other types.</param>
/// <param name="UnmatchedLearners">Chose an option that is not there any more; 0 for the other types.</param>
/// <param name="WrongAnswers">For TypedAnswer and NumberAnswer: the most common ones, without blank ones.</param>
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
