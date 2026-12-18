// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ ProblemId, ProblemCode, ProblemTitle

namespace Llm.Application.Courses.Dtos;

/// <summary>Matches `LessonSummary` in frontend/src/types/api.ts.</summary>
public record LessonListItem(
    Guid Id,
    Guid ChapterId,
    string Title,
    string? VideoUrl,
    int OrderIndex,
    bool IsCompleted,
    bool IsLocked);
