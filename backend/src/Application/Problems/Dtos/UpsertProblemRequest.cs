using CodeForge.Domain.Enums;

namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `UpsertProblemInput` in frontend/src/types/api.ts. TestCases = null keeps the existing tests.</summary>
public record UpsertProblemRequest(
    string Code, string Title, string StatementMarkdown, string? EditorialMarkdown, Difficulty? Difficulty,
    int TimeLimitMs, int MemoryLimitKb, IReadOnlyList<string>? Tags, bool IsPublic,
    IReadOnlyList<UpsertTestCaseRequest>? TestCases);

public record UpsertTestCaseRequest(string? Input, string? ExpectedOutput, bool IsSample, int OrderIndex);
