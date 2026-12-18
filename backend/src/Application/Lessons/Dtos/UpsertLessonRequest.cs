// LỊCH SỬ THAY ĐỔI
// 2026-12-18: bỏ ProblemId

namespace CodeForge.Application.Lessons.Dtos;

public record UpsertLessonRequest(Guid ChapterId, string Title, string? ContentMarkdown, string? VideoUrl, int OrderIndex);
