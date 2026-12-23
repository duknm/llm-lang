// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

/// <summary>
/// One review of a card. The "Before" fields match the revlog of ts-fsrs (state before the review),
/// so the history can be replayed or moved to another FSRS version. All times are UTC.
/// </summary>
public class ReviewLog : Entity
{
    public Guid ReviewCardId { get; set; }
    public ReviewCard ReviewCard { get; set; } = null!;
    public ReviewRating Rating { get; set; }
    public DateTime ReviewedAt { get; set; }

    public ReviewState StateBefore { get; set; }
    public DateTime DueAtBefore { get; set; }
    public DateTime? LastReviewAtBefore { get; set; }
    public double StabilityBefore { get; set; }
    public double DifficultyBefore { get; set; }
    public double ScheduledDaysBefore { get; set; }
    public int LearningStepBefore { get; set; }

    public ReviewState StateAfter { get; set; }
    public DateTime DueAtAfter { get; set; }
    public double StabilityAfter { get; set; }
    public double DifficultyAfter { get; set; }
    public double ScheduledDaysAfter { get; set; }
    public int LearningStepAfter { get; set; }
}
