// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

namespace Llm.Application.Courses.Dtos;

public record ImportChapterRequest(string? Title, IReadOnlyList<ImportLessonRequest>? Lessons);
