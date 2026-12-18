using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Courses;
using CodeForge.Application.Dashboard.Dtos;
using CodeForge.Application.Users.Dtos;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Dashboard;

/// <summary>
/// Dashboard numbers for the management area. Admin sees the whole system; an Author sees only
/// their own courses, problems and the submissions to those problems. Only finished (Done) submissions count.
/// Every number is an aggregate query, so no submission is loaded into memory.
/// </summary>
public class ManageStatsService(IAppDbContext db, ICurrentUser user)
{
    public async Task<ManageStatsResponse> GetAsync(CancellationToken ct)
    {
        var userId = user.RequireEditor();
        var isAdmin = user.IsAdmin;

        var courses = db.Courses.AsNoTracking();
        var lessons = db.Lessons.AsNoTracking();
        var problems = db.Problems.AsNoTracking();
        var testCases = db.TestCases.AsNoTracking();
        var submissions = db.Submissions.AsNoTracking().Where(s => s.Status == SubmissionStatus.Done);
        if (!isAdmin)
        {
            courses = courses.Where(c => c.OwnerId == userId);
            lessons = lessons.Where(l => l.Chapter.Course.OwnerId == userId);
            problems = problems.Where(p => p.OwnerId == userId);
            testCases = testCases.Where(t => t.Problem.OwnerId == userId);
            submissions = submissions.Where(s => s.Problem.OwnerId == userId);
        }

        // Same as the frontend mock: the Author count is system-wide; an Author's "users" are the
        // distinct people enrolled in their courses.
        var usersByRole = await db.Users.AsNoTracking()
            .GroupBy(u => u.Role)
            .Select(g => new { Role = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Role, x => x.Count, ct);
        var totalAuthors = usersByRole.GetValueOrDefault(UserRole.Author);
        int totalUsers, totalLearners;
        if (isAdmin)
        {
            totalUsers = usersByRole.Values.Sum();
            totalLearners = usersByRole.GetValueOrDefault(UserRole.Learner);
        }
        else
        {
            totalUsers = totalLearners = await db.Enrollments.AsNoTracking()
                .Where(e => e.Course.OwnerId == userId)
                .Select(e => e.UserId)
                .Distinct()
                .CountAsync(ct);
        }

        var coursesByStatus = await courses
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);
        var totalLessons = await lessons.CountAsync(ct);
        var totalTestCases = await testCases.CountAsync(ct);

        var breakdown = await submissions
            .GroupBy(s => new { s.Language, s.Verdict })
            .Select(g => new { g.Key.Language, g.Key.Verdict, Count = g.Count() })
            .ToListAsync(ct);
        int VerdictCount(Verdict verdict) => breakdown.Where(r => r.Verdict == verdict).Sum(r => r.Count);
        int LanguageCount(ProgrammingLanguage language) => breakdown.Where(r => r.Language == language).Sum(r => r.Count);
        var totalSubmissions = breakdown.Sum(r => r.Count);

        var problemList = await problems
            .Select(p => new { p.Id, p.Code, p.Title, p.Difficulty })
            .ToListAsync(ct);
        var countsByProblem = await submissions
            .GroupBy(s => s.ProblemId)
            .Select(g => new { ProblemId = g.Key, Total = g.Count(), Accepted = g.Count(s => s.Verdict == Verdict.AC) })
            .ToDictionaryAsync(x => x.ProblemId, ct);
        var problemStats = problemList
            .Select(p =>
            {
                var total = countsByProblem.TryGetValue(p.Id, out var row) ? row.Total : 0;
                var accepted = row?.Accepted ?? 0;
                return new ProblemStatItem(p.Id, p.Code, p.Title, p.Difficulty, total, accepted,
                    CourseOutline.ProgressPercent(accepted, total));
            })
            .OrderByDescending(p => p.SubmissionCount).ThenBy(p => p.Code, StringComparer.Ordinal)
            .ToList();

        return new ManageStatsResponse(
            isAdmin ? "all" : "author",
            totalUsers,
            totalLearners,
            totalAuthors,
            coursesByStatus.GetValueOrDefault(CourseStatus.Published),
            coursesByStatus.GetValueOrDefault(CourseStatus.Draft),
            totalLessons,
            problemList.Count,
            totalTestCases,
            totalSubmissions,
            CourseOutline.ProgressPercent(VerdictCount(Verdict.AC), totalSubmissions),
            new VerdictCounts(
                VerdictCount(Verdict.AC), VerdictCount(Verdict.WA), VerdictCount(Verdict.TLE), VerdictCount(Verdict.MLE),
                VerdictCount(Verdict.RE), VerdictCount(Verdict.CE), VerdictCount(Verdict.IE)),
            new LanguageCounts(
                LanguageCount(ProgrammingLanguage.C), LanguageCount(ProgrammingLanguage.Cpp),
                LanguageCount(ProgrammingLanguage.Python), LanguageCount(ProgrammingLanguage.Java)),
            problemStats);
    }
}
