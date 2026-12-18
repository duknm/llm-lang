namespace CodeForge.Application.Problems.Dtos;

/// <summary>
/// Matches `ProblemDetail` in frontend/src/types/api.ts.
/// SampleTestCases must only ever contain tests with IsSample = true (hidden tests never leave the server).
/// </summary>
public record ProblemDetailResponse : ProblemListItem
{
    public string StatementMarkdown { get; init; } = string.Empty;
    public IReadOnlyList<TestCaseResponse> SampleTestCases { get; init; } = [];
    public LinkedLessonContextResponse? LinkedLessonContext { get; init; }
    public bool HasEditorial { get; init; }

    public int CommentCount { get; init; }
}
