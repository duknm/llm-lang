// LỊCH SỬ THAY ĐỔI
// 2026-12-30: sửa chú thích của Options vì có thêm loại câu số
// 2026-12-28: thêm bài đọc của câu hỏi
// 2026-12-23: thêm WordText
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

public class QuizQuestion : Entity
{
    public Guid QuizId { get; set; }
    public Quiz Quiz { get; set; } = null!;
    public Guid? PassageId { get; set; }
    public QuizPassage? Passage { get; set; }
    public int OrderIndex { get; set; }
    public QuizQuestionType Type { get; set; }
    public string Prompt { get; set; } = string.Empty;

    /// <summary>Text the browser reads aloud (listening questions).</summary>
    public string? AudioText { get; set; }

    /// <summary>Choices of a SingleChoice question; empty for the other types.</summary>
    public List<string> Options { get; set; } = [];

    /// <summary>Accepted answers. Never sent to learners before they submit.</summary>
    public List<string> Answers { get; set; } = [];
    public string? Explanation { get; set; }

    /// <summary>The word this question tests. Can give the answer away: never sent to learners before they submit.</summary>
    public string? WordText { get; set; }
}
