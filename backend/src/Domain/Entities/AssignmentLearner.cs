// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Domain.Entities;

/// <summary>
/// What is special about one learner: chosen for an assignment that is not for the whole class, or given another due time.
/// The row stays when they leave the class, so that it counts again when they come back.
/// </summary>
public class AssignmentLearner : Entity
{
    public Guid AssignmentId { get; set; }
    public Assignment Assignment { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    /// <summary>Only matters when the assignment is not for the whole class.</summary>
    public bool IsAssigned { get; set; }

    /// <summary>UTC. Null for the due time of the assignment.</summary>
    public DateTime? DueAt { get; set; }
}
