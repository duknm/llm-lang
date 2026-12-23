// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Enums;

/// <summary>Card state, same meaning and order as State in ts-fsrs.</summary>
public enum ReviewState
{
    New,
    Learning,
    Review,
    Relearning,
}
