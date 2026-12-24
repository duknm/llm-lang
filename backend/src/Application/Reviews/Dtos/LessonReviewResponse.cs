// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>
/// How many words of a lesson the caller already reviews. AddedCount is what this request added.
/// NewCardsToday counts every source, because the daily limit is per learner.
/// </summary>
public record LessonReviewResponse(int AddedCount, int StartedCount, int WordCount, int NewCardsToday, int DailyLimit);
