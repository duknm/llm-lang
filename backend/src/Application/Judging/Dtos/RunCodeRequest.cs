using CodeForge.Domain.Enums;

namespace CodeForge.Application.Judging.Dtos;

public record RunCodeRequest(ProgrammingLanguage? Language, string SourceCode, string? Input, string? ProblemCode);
