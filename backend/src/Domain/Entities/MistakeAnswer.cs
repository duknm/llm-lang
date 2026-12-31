// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, một lượt làm lại trong sổ câu sai

namespace Llm.Domain.Entities;

/// <summary>
/// One answer given while practising mistakes. Not a QuizAttempt: it changes no score, progress or number of the class.
/// Rows are only added, never changed. Id is made by the browser: the same one twice is one answer.
/// </summary>
public class MistakeAnswer : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid QuestionId { get; set; }
    public QuizQuestion Question { get; set; } = null!;

    /// <summary>A copy: an answer to another prompt does not count for the question any more.</summary>
    public string Prompt { get; set; } = string.Empty;
    public string GivenAnswer { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
}
