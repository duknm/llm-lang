using CodeForge.Domain.Enums;

namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `ProblemSummary` in frontend/src/types/api.ts.</summary>
public record ProblemListItem
{
    public Guid Id { get; init; }
    public Guid OwnerId { get; init; }
    public string OwnerName { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public Difficulty Difficulty { get; init; }
    public int TimeLimitMs { get; init; }
    public int MemoryLimitKb { get; init; }
    public IReadOnlyList<string> Tags { get; init; } = [];
    public bool IsPublic { get; init; }
    public bool IsSolved { get; init; }
    public string? CourseSlug { get; init; }
    public string? CourseTitle { get; init; }
}
