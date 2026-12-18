using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Courses.Dtos;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Users.Dtos;

/// <summary>Matches `UserProfileStats` in frontend/src/types/api.ts.</summary>
public record UserProfileResponse(
    UserResponse User,
    int SolvedCount,
    int TotalSubmissions,
    int AcSubmissionsCount,
    ProgrammingLanguage? FavoriteLanguage,
    LanguageCounts LanguageCounts,
    IReadOnlyList<SolvedProblemItem> SolvedProblems,
    IReadOnlyList<CourseListItem> EnrolledCourses);
