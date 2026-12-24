// LỊCH SỬ THAY ĐỔI
// 2026-12-24: đổi tên từ StartWordListRequest, dùng cho cả từ của bài
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>DayStart: start of the learner's local day, as a UTC instant.</summary>
public record NewCardsRequest(DateTimeOffset? DayStart);
