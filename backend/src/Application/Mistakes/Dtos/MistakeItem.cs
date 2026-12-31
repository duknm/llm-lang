// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Mistakes.Dtos;

/// <summary>
/// A question in the book of mistakes. With its answers, unlike QuizQuestionResponse: the learner has already seen them
/// after the attempt that brought it here. GivenAnswer and WrongAt are those of the latest wrong answer.
/// RetryAt: until then another right answer would not count; null when there is no right one yet.
/// Revision names the question as it is now: it goes back with the answer.
/// </summary>
public record MistakeItem(
    Guid QuestionId, Guid CourseId, Guid? LessonId, Guid? AssignmentId, string SourceTitle,
    QuizQuestionType Type, string Prompt, string? AudioText, string? WordText, IReadOnlyList<string> Options,
    IReadOnlyList<string> CorrectAnswers, string? Explanation, Guid? PassageId,
    string GivenAnswer, DateTime WrongAt, int RightCount, DateTime? RetryAt, string Revision);
