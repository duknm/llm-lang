// LỊCH SỬ THAY ĐỔI
// 2026-12-18: bỏ ProblemId, ProblemCode, ProblemTitle

namespace CodeForge.Application.Courses.Dtos;

/// <summary>Matches `LessonSummary` in frontend/src/types/api.ts.</summary>
public record LessonListItem(
    Guid Id,
    Guid ChapterId,
    string Title,
    string? VideoUrl,
    int OrderIndex,
    bool IsCompleted,
    bool IsLocked);
