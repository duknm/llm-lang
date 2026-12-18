// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ ProblemId

namespace Llm.Application.Lessons.Dtos;

public record UpsertLessonRequest(Guid ChapterId, string Title, string? ContentMarkdown, string? VideoUrl, int OrderIndex);
