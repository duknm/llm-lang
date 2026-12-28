// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

namespace Llm.Domain.Entities;

/// <summary>
/// A text shared by several questions of one quiz, which stand next to each other. It has no order of its own:
/// it comes where its first question is.
/// </summary>
public class QuizPassage : Entity
{
    public Guid QuizId { get; set; }
    public Quiz Quiz { get; set; } = null!;
    public string? Title { get; set; }

    /// <summary>Plain text with line breaks, not Markdown.</summary>
    public string Content { get; set; } = string.Empty;
    public string? Source { get; set; }
}
