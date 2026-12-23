// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>One graded submission of a quiz. Rows are only added, never changed.</summary>
public class QuizAttempt : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid QuizId { get; set; }
    public Quiz Quiz { get; set; } = null!;
    public int CorrectCount { get; set; }
    public int TotalCount { get; set; }
    public bool Passed { get; set; }

    public List<QuizAttemptAnswer> Answers { get; set; } = [];
}
