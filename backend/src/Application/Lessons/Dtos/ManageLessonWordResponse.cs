// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file

namespace Llm.Application.Lessons.Dtos;

/// <summary>Author / Admin view of a word. The Id stays the same between saves: send it back.</summary>
public record ManageLessonWordResponse(
    Guid Id, string Text, string? TextAlt, string? Reading, string MeaningVi, string? Example);
