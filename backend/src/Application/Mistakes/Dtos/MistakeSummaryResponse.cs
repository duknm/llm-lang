// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

namespace Llm.Application.Mistakes.Dtos;

/// <summary>NextDueAt: when the next question that has to wait can be answered again; null when none has to.</summary>
public record MistakeSummaryResponse(int Total, int DueCount, DateTime? NextDueAt, DateTime ServerNow);
