// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>The learner's answer to one question. Keeps a copy of the prompt, so it survives edits and deletion.</summary>
public class QuizAttemptAnswer : Entity
{
    public Guid AttemptId { get; set; }
    public QuizAttempt Attempt { get; set; } = null!;

    /// <summary>Null once the question has been deleted.</summary>
    public Guid? QuestionId { get; set; }
    public QuizQuestion? Question { get; set; }
    public string Prompt { get; set; } = string.Empty;
    public string GivenAnswer { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
}
