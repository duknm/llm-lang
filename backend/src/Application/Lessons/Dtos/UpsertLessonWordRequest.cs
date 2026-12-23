// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Lessons.Dtos;

public record UpsertLessonWordRequest(string Text, string? TextAlt, string? Reading, string MeaningVi, string? Example);
