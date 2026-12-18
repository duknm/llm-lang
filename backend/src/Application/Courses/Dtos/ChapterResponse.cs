// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Application.Courses.Dtos;

/// <summary>Matches `ChapterWithLessons` in frontend/src/types/api.ts.</summary>
public record ChapterResponse(Guid Id, Guid CourseId, string Title, int OrderIndex, IReadOnlyList<LessonListItem> Lessons);
