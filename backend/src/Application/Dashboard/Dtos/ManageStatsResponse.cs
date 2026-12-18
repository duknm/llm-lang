using CodeForge.Application.Users.Dtos;

namespace CodeForge.Application.Dashboard.Dtos;

/// <summary>Matches `ManageDashboardStats` in frontend/src/types/api.ts. Scope is "all" (Admin) or "author".</summary>
public record ManageStatsResponse(
    string Scope,
    int TotalUsers,
    int TotalLearners,
    int TotalAuthors,
    int PublishedCourses,
    int DraftCourses,
    int TotalLessons,
    int TotalProblems,
    int TotalTestCases,
    int TotalSubmissions,
    int AcRatePercent,
    VerdictCounts VerdictBreakdown,
    LanguageCounts LanguageBreakdown,
    IReadOnlyList<ProblemStatItem> ProblemStats);
