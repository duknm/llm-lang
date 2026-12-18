namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `ManageProblemDetail` in frontend/src/types/api.ts. Contains hidden tests: management endpoints only.</summary>
public record ManageProblemDetailResponse : ProblemDetailResponse
{
    public string? EditorialMarkdown { get; init; }
    public IReadOnlyList<TestCaseResponse> AllTestCases { get; init; } = [];
}
