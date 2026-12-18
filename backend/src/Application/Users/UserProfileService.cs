using CodeForge.Application.Abstractions;
using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses;
using CodeForge.Application.Users.Dtos;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Users;

/// <summary>Statistics for the logged-in user's profile page. Only finished (Done) submissions count.</summary>
public class UserProfileService(IAppDbContext db, ICurrentUser currentUser, CourseService courses)
{
    /// <summary>Tie-break order for the favourite language, same as the frontend mock.</summary>
    private static readonly ProgrammingLanguage[] LanguageOrder =
        [ProgrammingLanguage.C, ProgrammingLanguage.Cpp, ProgrammingLanguage.Python, ProgrammingLanguage.Java];

    public async Task<UserProfileResponse> GetMyProfileAsync(CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new UserResponse(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt))
            .FirstOrDefaultAsync(ct)
            // Same as GET /api/auth/me: a valid token for a deleted user means "not logged in".
            ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        var finished = db.Submissions.AsNoTracking()
            .Where(s => s.UserId == userId && s.Status == SubmissionStatus.Done);

        var byLanguage = await finished
            .GroupBy(s => s.Language)
            .Select(g => new { Language = g.Key, Total = g.Count(), Accepted = g.Count(s => s.Verdict == Verdict.AC) })
            .ToDictionaryAsync(x => x.Language, ct);
        int CountOf(ProgrammingLanguage language) => byLanguage.TryGetValue(language, out var row) ? row.Total : 0;

        ProgrammingLanguage? favorite = null;
        var maxCount = 0;
        foreach (var language in LanguageOrder)
        {
            if (CountOf(language) > maxCount)
            {
                maxCount = CountOf(language);
                favorite = language;
            }
        }

        var solved = await finished
            .Where(s => s.Verdict == Verdict.AC)
            .GroupBy(s => s.ProblemId)
            .Select(g => new { ProblemId = g.Key, SolvedAt = g.Min(s => s.CreatedAt) })
            .Join(db.Problems, s => s.ProblemId, p => p.Id,
                (s, p) => new { p.Id, p.Code, p.Title, p.Difficulty, s.SolvedAt })
            .ToListAsync(ct);
        var solvedProblems = solved
            .OrderByDescending(p => p.SolvedAt).ThenBy(p => p.Code)
            .Select(p => new SolvedProblemItem(p.Id, p.Code, p.Title, p.Difficulty, p.SolvedAt))
            .ToList();

        // Learners who studied before the enroll endpoint existed have progress but no Enrollment row.
        var enrolledCourses = (await courses.GetPublishedAsync(ct))
            .Where(c => c.IsEnrolled || c.CompletedLessons > 0)
            .ToList();

        return new UserProfileResponse(
            user,
            solvedProblems.Count,
            byLanguage.Values.Sum(x => x.Total),
            byLanguage.Values.Sum(x => x.Accepted),
            favorite,
            new LanguageCounts(
                CountOf(ProgrammingLanguage.C),
                CountOf(ProgrammingLanguage.Cpp),
                CountOf(ProgrammingLanguage.Python),
                CountOf(ProgrammingLanguage.Java)),
            solvedProblems,
            enrolledCourses);
    }
}
