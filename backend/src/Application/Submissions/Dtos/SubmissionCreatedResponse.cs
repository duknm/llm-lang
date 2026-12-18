using CodeForge.Domain.Enums;

namespace CodeForge.Application.Submissions.Dtos;

public record SubmissionCreatedResponse(Guid Id, SubmissionStatus Status);
