using CodeForge.Domain.Enums;

namespace CodeForge.Application.Submissions.Dtos;

public record SubmissionTestResultResponse(
    Guid Id, Guid SubmissionId, Guid TestCaseId, int OrderIndex, bool IsSample, Verdict Verdict, int TimeMs, int MemoryKb);
