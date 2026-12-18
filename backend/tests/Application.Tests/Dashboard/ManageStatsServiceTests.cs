using System.Text.Json;
using System.Text.Json.Serialization;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Dashboard;
using CodeForge.Application.Dashboard.Dtos;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Application.Users.Dtos;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;

namespace CodeForge.Application.Tests.Dashboard;

public class ManageStatsServiceTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid DraftCourse = Guid.Parse("20000000-0000-0000-0000-000000000003");
    private static readonly Guid EvenOddProblem = Guid.Parse("50000000-0000-0000-0000-000000000003");
    private static readonly Guid TwoSumProblem = Guid.Parse("50000000-0000-0000-0000-000000000007");

    [Fact]
    public async Task Get_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            new ManageStatsService(db, FakeCurrentUser.Guest).GetAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Get_ThrowsForbidden_ForLearner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new ManageStatsService(db, FakeCurrentUser.Learner).GetAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Get_CountsWholeSystem_ForAdmin()
    {
        await using var db = await SeedSubmissionsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Admin).GetAsync(CancellationToken.None);

        Assert.Equal("all", stats.Scope);
        Assert.Equal(6, stats.TotalUsers);
        Assert.Equal(3, stats.TotalLearners);
        Assert.Equal(2, stats.TotalAuthors);
        Assert.Equal(2, stats.PublishedCourses);
        Assert.Equal(1, stats.DraftCourses);
        Assert.Equal(8, stats.TotalLessons);
        Assert.Equal(7, stats.TotalProblems);
        Assert.Equal(27, stats.TotalTestCases);
        // Pending and Judging submissions are left out.
        Assert.Equal(8, stats.TotalSubmissions);
        Assert.Equal(38, stats.AcRatePercent); // 3 / 8 = 37.5%
        Assert.Equal(new VerdictCounts(AC: 3, WA: 1, TLE: 1, MLE: 0, RE: 1, CE: 1, IE: 1), stats.VerdictBreakdown);
        Assert.Equal(new LanguageCounts(C: 1, Cpp: 3, Python: 3, Java: 1), stats.LanguageBreakdown);

        Assert.Equal(7, stats.ProblemStats.Count);
        Assert.Equal(["HELLO", "TWOSUM", "SUM2"], stats.ProblemStats.Take(3).Select(p => p.Code));
        var twoSum = stats.ProblemStats[1];
        Assert.Equal((TwoSumProblem, Difficulty.Hard, 3, 1, 33),
            (twoSum.ProblemId, twoSum.Difficulty, twoSum.SubmissionCount, twoSum.AcCount, twoSum.AcRatePercent));
    }

    [Fact]
    public async Task Get_CountsOnlyOwnContent_ForAuthor()
    {
        await using var db = await SeedSubmissionsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Author).GetAsync(CancellationToken.None);

        Assert.Equal("author", stats.Scope);
        // Learner is enrolled in both of the author's courses but counts once; Linh is in another author's course.
        Assert.Equal(2, stats.TotalUsers);
        Assert.Equal(2, stats.TotalLearners);
        Assert.Equal(2, stats.TotalAuthors); // system-wide, as in the frontend mock
        Assert.Equal(2, stats.PublishedCourses);
        Assert.Equal(0, stats.DraftCourses);
        Assert.Equal(7, stats.TotalLessons);
        Assert.Equal(6, stats.TotalProblems);
        Assert.Equal(24, stats.TotalTestCases);
        // TWOSUM belongs to Author2, so its submissions are not counted here.
        Assert.Equal(5, stats.TotalSubmissions);
        Assert.Equal(40, stats.AcRatePercent);
        Assert.Equal(new VerdictCounts(AC: 2, WA: 1, TLE: 1, MLE: 0, RE: 0, CE: 1, IE: 0), stats.VerdictBreakdown);
        Assert.Equal(new LanguageCounts(C: 1, Cpp: 2, Python: 1, Java: 1), stats.LanguageBreakdown);

        Assert.Equal(
            [("HELLO", 3, 2, 67), ("SUM2", 2, 0, 0), ("EVENODD", 0, 0, 0), ("MAXARR", 0, 0, 0), ("PALIN", 0, 0, 0), ("PRIME", 0, 0, 0)],
            stats.ProblemStats.Select(p => (p.Code, p.SubmissionCount, p.AcCount, p.AcRatePercent)));
    }

    [Fact]
    public async Task Get_CountsOnlyOwnContent_ForSecondAuthor()
    {
        await using var db = await SeedSubmissionsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Author2).GetAsync(CancellationToken.None);

        Assert.Equal(1, stats.TotalUsers);
        Assert.Equal(0, stats.PublishedCourses);
        Assert.Equal(1, stats.DraftCourses);
        Assert.Equal(1, stats.TotalLessons);
        Assert.Equal(1, stats.TotalProblems);
        Assert.Equal(3, stats.TotalTestCases);
        Assert.Equal(3, stats.TotalSubmissions);
        Assert.Equal(33, stats.AcRatePercent);
        Assert.Equal(new VerdictCounts(AC: 1, WA: 0, TLE: 0, MLE: 0, RE: 1, CE: 0, IE: 1), stats.VerdictBreakdown);
        Assert.Equal(new LanguageCounts(C: 0, Cpp: 1, Python: 2, Java: 0), stats.LanguageBreakdown);
        Assert.Equal("TWOSUM", Assert.Single(stats.ProblemStats).Code);
    }

    [Fact]
    public async Task Get_SerializesAllVerdictAndLanguageKeys_EvenWhenZero()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var stats = await new ManageStatsService(db, FakeCurrentUser.Author2).GetAsync(CancellationToken.None);
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

        using var json = JsonDocument.Parse(JsonSerializer.Serialize(stats, options));
        var root = json.RootElement;

        Assert.Equal("author", root.GetProperty("scope").GetString());
        Assert.Equal(0, stats.AcRatePercent);
        Assert.Equal(["AC", "WA", "TLE", "MLE", "RE", "CE", "IE"],
            root.GetProperty("verdictBreakdown").EnumerateObject().Select(p => p.Name));
        Assert.All(root.GetProperty("verdictBreakdown").EnumerateObject(), p => Assert.Equal(0, p.Value.GetInt32()));
        Assert.Equal(["c", "cpp", "python", "java"],
            root.GetProperty("languageBreakdown").EnumerateObject().Select(p => p.Name));
        Assert.Equal("Hard", root.GetProperty("problemStats")[0].GetProperty("difficulty").GetString());
    }

    /// <summary>
    /// Author owns HELLO, SUM2, EVENODD (and more); Author2 owns TWOSUM and the draft course.
    /// </summary>
    private static async Task<AppDbContext> SeedSubmissionsAsync()
    {
        var db = await TestDb.CreateSeededAsync();
        db.Enrollments.AddRange(
            new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse },
            new Enrollment { UserId = SeedIds.Learner, CourseId = PythonCourse },
            new Enrollment { UserId = Minh, CourseId = PythonCourse },
            new Enrollment { UserId = Linh, CourseId = DraftCourse });
        db.Submissions.AddRange(
            Submission(SeedIds.Learner, SeedIds.HelloProblem, ProgrammingLanguage.Cpp, SubmissionStatus.Done, Verdict.AC),
            Submission(SeedIds.Learner, SeedIds.HelloProblem, ProgrammingLanguage.Cpp, SubmissionStatus.Done, Verdict.WA),
            Submission(Minh, SeedIds.HelloProblem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.AC),
            Submission(SeedIds.Learner, SeedIds.Sum2Problem, ProgrammingLanguage.Java, SubmissionStatus.Done, Verdict.TLE),
            Submission(Minh, SeedIds.Sum2Problem, ProgrammingLanguage.C, SubmissionStatus.Done, Verdict.CE),
            Submission(SeedIds.Learner, SeedIds.Sum2Problem, ProgrammingLanguage.Cpp, SubmissionStatus.Pending, null),
            Submission(SeedIds.Learner, EvenOddProblem, ProgrammingLanguage.Python, SubmissionStatus.Judging, null),
            Submission(Minh, TwoSumProblem, ProgrammingLanguage.Cpp, SubmissionStatus.Done, Verdict.AC),
            Submission(Linh, TwoSumProblem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.RE),
            Submission(Linh, TwoSumProblem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.IE));
        await db.SaveChangesAsync();
        return db;
    }

    private static Submission Submission(Guid userId, Guid problemId, ProgrammingLanguage language,
        SubmissionStatus status, Verdict? verdict) => new()
    {
        UserId = userId,
        ProblemId = problemId,
        Language = language,
        SourceCode = "code",
        Status = status,
        Verdict = verdict,
    };
}
