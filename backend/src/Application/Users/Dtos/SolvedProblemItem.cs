using CodeForge.Domain.Enums;

namespace CodeForge.Application.Users.Dtos;

/// <summary>SolvedAt is the time of the first AC submission.</summary>
public record SolvedProblemItem(Guid Id, string Code, string Title, Difficulty Difficulty, DateTime SolvedAt);
