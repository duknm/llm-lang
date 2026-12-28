// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm TimeLimitMinutes
// 2026-12-23: tạo file

namespace Llm.Application.Lessons.Dtos;

/// <summary>Quiz summary shown with a lesson. BestScorePercent is null before the first attempt.</summary>
public record LessonQuizResponse(int QuestionCount, int PassPercent, int? BestScorePercent, int? TimeLimitMinutes);
