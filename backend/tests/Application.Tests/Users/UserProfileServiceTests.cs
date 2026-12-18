using System.Text.Json;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Application.Users;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;

namespace CodeForge.Application.Tests.Users;

public class UserProfileServiceTests
{
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid DraftCourse = Guid.Parse("20000000-0000-0000-0000-000000000003");
    private static readonly Guid PalinProblem = Guid.Parse("50000000-0000-0000-0000-000000000006");
    private static readonly DateTime T0 = new(2026, 12, 6, 8, 0, 0, DateTimeKind.Utc);

    private static UserProfileService Service(AppDbContext db, FakeCurrentUser user) =>
        new(db, user, new CourseService(db, user));

    [Fact]
    public async Task GetMyProfile_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            Service(db, FakeCurrentUser.Guest).GetMyProfileAsync(CancellationToken.None));
    }

    [Fact]
    public async Task GetMyProfile_ReturnsAllFourLanguageKeysAsZero_WhenNoSubmissions()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var profile = await Service(db, FakeCurrentUser.Learner).GetMyProfileAsync(CancellationToken.None);

        Assert.Equal(SeedIds.Learner, profile.User.Id);
        Assert.Equal(0, profile.TotalSubmissions);
        Assert.Equal(0, profile.SolvedCount);
        Assert.Null(profile.FavoriteLanguage);
        Assert.Empty(profile.SolvedProblems);
        Assert.Empty(profile.EnrolledCourses);

        using var json = JsonDocument.Parse(JsonSerializer.Serialize(profile.LanguageCounts, JsonSerializerOptions.Web));
        var keys = json.RootElement.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetInt32());
        Assert.Equal(new Dictionary<string, int> { ["c"] = 0, ["cpp"] = 0, ["python"] = 0, ["java"] = 0 }, keys);
    }

    [Fact]
    public async Task GetMyProfile_CountsOnlyDoneSubmissions_AndUsesFirstAcTime()
    {
        await using var db = await TestDb.CreateSeededAsync();
        db.Submissions.AddRange(
            Submission(SeedIds.HelloProblem, ProgrammingLanguage.Cpp, SubmissionStatus.Done, Verdict.AC, T0),
            Submission(SeedIds.HelloProblem, ProgrammingLanguage.Cpp, SubmissionStatus.Done, Verdict.AC, T0.AddHours(1)),
            Submission(SeedIds.Sum2Problem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.WA, T0.AddHours(2)),
            Submission(SeedIds.Sum2Problem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.AC, T0.AddHours(3)),
            Submission(PalinProblem, ProgrammingLanguage.Java, SubmissionStatus.Pending, null, T0.AddHours(4)),
            Submission(PalinProblem, ProgrammingLanguage.Java, SubmissionStatus.Judging, null, T0.AddHours(5)));
        // Another user's submission never counts.
        db.Submissions.Add(Submission(PalinProblem, ProgrammingLanguage.C, SubmissionStatus.Done, Verdict.AC, T0, SeedIds.Admin));
        await db.SaveChangesAsync();

        var profile = await Service(db, FakeCurrentUser.Learner).GetMyProfileAsync(CancellationToken.None);

        Assert.Equal(4, profile.TotalSubmissions);
        Assert.Equal(3, profile.AcSubmissionsCount);
        Assert.Equal(2, profile.SolvedCount);
        Assert.Equal(new(0, 2, 2, 0), profile.LanguageCounts);
        // Tie between cpp and python: the first in c, cpp, python, java order wins.
        Assert.Equal(ProgrammingLanguage.Cpp, profile.FavoriteLanguage);
        Assert.Equal(
            [("SUM2", T0.AddHours(3)), ("HELLO", T0)],
            profile.SolvedProblems.Select(p => (p.Code, p.SolvedAt)));
    }

    [Fact]
    public async Task GetMyProfile_EnrolledCourses_IncludesEnrolledOrProgressedPublishedCourses()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        // Not enrolled, but solved the Python course's PALIN lesson.
        db.Submissions.Add(Submission(PalinProblem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.AC, T0));
        // Enrolled in a draft course: hidden from learners.
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = DraftCourse });
        await db.SaveChangesAsync(ct);
        var service = Service(db, FakeCurrentUser.Learner);

        var progressed = Assert.Single((await service.GetMyProfileAsync(ct)).EnrolledCourses);
        Assert.Equal(PythonCourse, progressed.Id);
        Assert.False(progressed.IsEnrolled);
        Assert.Equal(1, progressed.CompletedLessons);

        // Enrolled without progress.
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync(ct);

        var courses = (await service.GetMyProfileAsync(ct)).EnrolledCourses;
        Assert.Equal([SeedIds.CppCourse, PythonCourse], courses.Select(c => c.Id));
        Assert.True(courses[0].IsEnrolled);
        Assert.Equal(0, courses[0].CompletedLessons);
    }

    [Fact]
    public async Task GetMyProfile_EnrolledCourses_IsEmpty_WhenNotEnrolledAndNoProgress()
    {
        await using var db = await TestDb.CreateSeededAsync();
        // Progress of another user must not leak into this profile.
        db.Submissions.Add(Submission(PalinProblem, ProgrammingLanguage.Python, SubmissionStatus.Done, Verdict.AC, T0, SeedIds.Admin));
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Admin, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();

        var profile = await Service(db, FakeCurrentUser.Learner).GetMyProfileAsync(CancellationToken.None);

        Assert.Empty(profile.EnrolledCourses);
    }

    private static Submission Submission(Guid problemId, ProgrammingLanguage language, SubmissionStatus status,
        Verdict? verdict, DateTime createdAt, Guid? userId = null) => new()
    {
        UserId = userId ?? SeedIds.Learner,
        ProblemId = problemId,
        Language = language,
        SourceCode = "code",
        Status = status,
        Verdict = verdict,
        CreatedAt = createdAt,
    };
}
