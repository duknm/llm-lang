// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>NewCardsToday counts every list, because the daily limit is per learner.</summary>
public record StartWordListResponse(int AddedCount, int NewCardsToday, int DailyLimit, int RemainingWords);
