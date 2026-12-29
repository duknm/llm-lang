// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm lựa chọn, giải thích, chữ để nghe và bài đọc của câu hỏi hiện tại
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// CurrentAnswers and everything after it belong to the question as it is now: the same as at that time only when the
/// state is Unchanged. Empty for PromptChanged and Deleted. PassageId points into LearnerAttemptResponse.Passages.
/// </summary>
public record LearnerAnswerItem(
    string Prompt,
    string? WordText,
    string GivenAnswer,
    bool IsCorrect,
    QuestionState QuestionState,
    IReadOnlyList<string> CurrentAnswers,
    IReadOnlyList<string> Options,
    string? Explanation,
    string? AudioText,
    Guid? PassageId);
