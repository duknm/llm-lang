// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments;

/// <summary>How one learner is doing with one assignment. Never stored: it changes with the clock and the due time.</summary>
public enum AssignmentStatus
{
    /// <summary>Nothing submitted, and still in time.</summary>
    Waiting,
    OnTime,
    Late,

    /// <summary>Nothing submitted, and the due time has passed.</summary>
    Overdue,
}
