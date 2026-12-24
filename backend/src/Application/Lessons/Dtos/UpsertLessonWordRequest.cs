// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm Id của từ đã lưu
// 2026-12-23: tạo file

namespace Llm.Application.Lessons.Dtos;

/// <summary>With an Id the word is updated in place, so learners keep their cards for it. See LessonWordManageService.</summary>
public record UpsertLessonWordRequest(
    string Text, string? TextAlt, string? Reading, string MeaningVi, string? Example, Guid? Id = null);
