// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>DayStart: start of the learner's local day, as a UTC instant.</summary>
public record StartWordListRequest(DateTimeOffset? DayStart);
