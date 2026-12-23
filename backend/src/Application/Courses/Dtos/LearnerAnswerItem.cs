// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// CurrentAnswers are the answers of the question as it is now: the answers at that time only when the state is Unchanged.
/// Empty for PromptChanged and Deleted.
/// </summary>
public record LearnerAnswerItem(
    string Prompt,
    string? WordText,
    string GivenAnswer,
    bool IsCorrect,
    QuestionState QuestionState,
    IReadOnlyList<string> CurrentAnswers);
