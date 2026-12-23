// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Lessons.Dtos;

/// <summary>Replaces the whole list, in the order given; it may be empty. Version is the one that was loaded.</summary>
public record UpsertLessonWordsRequest(int Version, IReadOnlyList<UpsertLessonWordRequest> Words);
