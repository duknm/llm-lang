using CodeForge.Domain.Enums;

namespace CodeForge.Application.Leaderboard.Dtos;

public record LeaderboardEntry(
    int Rank,
    Guid UserId,
    string DisplayName,
    UserRole Role,
    int SolvedCount,
    int TotalSubmissions,
    DateTime LastAcAt);
