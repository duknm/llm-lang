// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thẻ trỏ tới một Word hoặc một LessonWord
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

/// <summary>
/// One learner's flashcard for one word, either of the shared vocabulary or of a lesson: the FSRS-6 card state computed by ts-fsrs in the frontend.
/// Private to its owner, including from Author and Admin. All times are UTC.
/// </summary>
public class ReviewCard : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    /// <summary>Exactly one of WordId and LessonWordId is set (check constraint).</summary>
    public Guid? WordId { get; set; }
    public Word? Word { get; set; }
    public Guid? LessonWordId { get; set; }
    public LessonWord? LessonWord { get; set; }

    public ReviewState State { get; set; } = ReviewState.New;
    public DateTime DueAt { get; set; }
    public DateTime? LastReviewAt { get; set; }
    public double Stability { get; set; }
    public double Difficulty { get; set; }
    public double ScheduledDays { get; set; }
    public int LearningStep { get; set; }

    /// <summary>Number of reviews. Also the concurrency token: it grows by one with every review.</summary>
    public int Reps { get; set; }
    public int Lapses { get; set; }
}
