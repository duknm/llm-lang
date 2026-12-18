namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `TestCase` in frontend/src/types/api.ts.</summary>
public record TestCaseResponse(Guid Id, Guid ProblemId, string Input, string ExpectedOutput, bool IsSample, int OrderIndex);
