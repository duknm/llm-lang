using CodeForge.Application.Submissions.Dtos;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Problems.Dtos;

/// <summary>Matches `ValidateSolutionResponse` in frontend/src/types/api.ts. Never stored as a submission.</summary>
public record ValidateSolutionResponse(
    bool IsValid, Verdict Verdict, int PassedCount, int TotalCount, string? CompileOutput,
    IReadOnlyList<SubmissionTestResultResponse> TestResults);
