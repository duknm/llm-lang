using CodeForge.Domain.Enums;

namespace CodeForge.Application.Submissions.Dtos;

public record CreateSubmissionRequest(Guid ProblemId, ProgrammingLanguage? Language, string SourceCode);
