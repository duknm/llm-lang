namespace CodeForge.Application.Courses.Dtos;

/// <summary>Matches `LessonSummary` in frontend/src/types/api.ts.</summary>
public record LessonListItem(
    Guid Id,
    Guid ChapterId,
    string Title,
    string? VideoUrl,
    Guid? ProblemId,
    string? ProblemCode,
    string? ProblemTitle,
    int OrderIndex,
    bool IsCompleted,
    bool IsLocked);
