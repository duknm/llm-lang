// LỊCH SỬ THAY ĐỔI
// 2026-12-24: từ có Id
// 2026-12-23: tạo file

namespace Llm.Application.Lessons.Dtos;

/// <summary>Version is 0 while the list has never been saved. Send it back when saving.</summary>
public record ManageLessonWordsResponse(int Version, IReadOnlyList<ManageLessonWordResponse> Words);
