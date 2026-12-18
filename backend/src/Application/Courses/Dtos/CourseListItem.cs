using CodeForge.Domain.Enums;

namespace CodeForge.Application.Courses.Dtos;

/// <summary>Matches `CourseSummary` in frontend/src/types/api.ts.</summary>
public record CourseListItem
{
    public Guid Id { get; init; }
    public Guid OwnerId { get; init; }
    public string OwnerName { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public CourseLevel Level { get; init; }
    public string? ThumbnailUrl { get; init; }
    public CourseStatus Status { get; init; }
    public int OrderIndex { get; init; }
    public int ChapterCount { get; init; }
    public int LessonCount { get; init; }
    public int CompletedLessons { get; init; }
    public int ProgressPercent { get; init; }
    public bool IsEnrolled { get; init; }
    public bool SequentialLock { get; init; }
}
