// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, bài tập về nhà có hạn nộp

namespace Llm.Domain.Entities;

/// <summary>
/// Homework of a course. It belongs to no chapter and never counts as progress. It has a quiz of its own, also when it was
/// made from the quiz of a lesson: neither changes with the other.
/// </summary>
public class Assignment : Entity
{
    public Guid CourseId { get; set; }
    public Course Course { get; set; } = null!;
    public string Title { get; set; } = string.Empty;

    /// <summary>Plain text with line breaks, not Markdown.</summary>
    public string? Note { get; set; }

    /// <summary>UTC. A learner can have a due time of their own (AssignmentLearner.DueAt).</summary>
    public DateTime DueAt { get; set; }

    /// <summary>Null for no limit.</summary>
    public int? MaxAttempts { get; set; }

    /// <summary>After the due time, whoever has submitted nothing yet may still submit once.</summary>
    public bool AllowLate { get; set; }

    /// <summary>Until the due time of the learner has passed, they only get their score.</summary>
    public bool ShowAnswersAfterDue { get; set; }

    /// <summary>Also those who join before the due time. Otherwise only the learners with IsAssigned.</summary>
    public bool IsForWholeClass { get; set; } = true;

    /// <summary>Null while it is a draft that learners do not see.</summary>
    public DateTime? AssignedAt { get; set; }

    /// <summary>Raised by every save of the assignment itself, so that two editors cannot overwrite each other.</summary>
    public int Version { get; set; }

    /// <summary>Null for a draft whose questions are not written yet.</summary>
    public Quiz? Quiz { get; set; }
    public List<AssignmentLearner> Learners { get; set; } = [];
}
