namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `LinkedCourseLessonContext` in frontend/src/types/api.ts.</summary>
public record LinkedLessonContextResponse
{
    public Guid CourseId { get; init; }
    public string CourseSlug { get; init; } = string.Empty;
    public string CourseTitle { get; init; } = string.Empty;
    public Guid LessonId { get; init; }
    public string LessonTitle { get; init; } = string.Empty;
    public int LessonPosition { get; init; }
    public int TotalCourseLessons { get; init; }
    public bool IsLessonCompleted { get; init; }
    public Guid? PrevLessonId { get; init; }
    public string? PrevLessonTitle { get; init; }
    public Guid? NextLessonId { get; init; }
    public string? NextLessonTitle { get; init; }
}
