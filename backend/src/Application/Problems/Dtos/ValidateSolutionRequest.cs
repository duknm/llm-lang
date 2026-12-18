using CodeForge.Domain.Enums;

namespace CodeForge.Application.Problems.Dtos;

public record ValidateSolutionRequest(ProgrammingLanguage? Language, string SourceCode);
