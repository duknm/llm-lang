// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm ClientId (mã lượt làm) và Number (số thứ tự lần làm bài về nhà)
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

    /// <summary>
    /// Made by the browser when the learner starts, and sent again with every retry: the same one twice is one submission.
    /// Null when sent by a page older than this field.
    /// </summary>
    public Guid? ClientId { get; set; }

    /// <summary>
    /// Homework only: 1 for the learner's first submission, then 2... Its unique index keeps two submissions at the same
    /// moment from both taking the last allowed one.
    /// </summary>
    public int? Number { get; set; }

    public List<QuizAttemptAnswer> Answers { get; set; } = [];
}
