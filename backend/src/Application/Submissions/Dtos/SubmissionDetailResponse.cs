using CodeForge.Domain.Enums;

namespace CodeForge.Application.Submissions.Dtos;

public record SubmissionDetailResponse(
    Guid Id, Guid UserId, string UserDisplayName, Guid ProblemId, string ProblemCode, string ProblemTitle,
    ProgrammingLanguage Language, SubmissionStatus Status, Verdict? Verdict, int PassedCount, int TotalCount,
    int MaxTimeMs, int MaxMemoryKb, DateTime CreatedAt, bool CanViewDetail, string SourceCode,
    string? CompileOutput, IReadOnlyList<SubmissionTestResultResponse> TestResults);
