using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Courses;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;

namespace CodeForge.Application.Tests.Courses;

public class CourseLearnersTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid EvenOddProblem = Guid.Parse("50000000-0000-0000-0000-000000000003");
    private static readonly Guid PalinProblem = Guid.Parse("50000000-0000-0000-0000-000000000006");
    private static readonly DateTime T0 = new(2026, 12, 6, 8, 0, 0, DateTimeKind.Utc);

    private static CourseManageService Service(AppDbContext db, FakeCurrentUser user) =>
        new(db, user, new CourseService(db, user));

    [Fact]
    public async Task GetLearners_ThrowsForbidden_ForLearner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service(db, FakeCurrentUser.Learner).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ThrowsForbidden_WhenAuthorDoesNotOwnCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service(db, FakeCurrentUser.Author2).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ThrowsNotFound_ForMissingCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<NotFoundException>(() =>
            Service(db, FakeCurrentUser.Admin).GetLearnersAsync(Guid.NewGuid(), CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ReturnsProgressAndLatestCourseSubmission_ForOwnerAndAdmin()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        db.Enrollments.AddRange(
            new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse, CreatedAt = T0 },
            new Enrollment { UserId = Minh, CourseId = SeedIds.CppCourse, CreatedAt = T0.AddMinutes(1) },
            new Enrollment { UserId = Linh, CourseId = SeedIds.CppCourse, CreatedAt = T0.AddMinutes(2) },
            new Enrollment { UserId = SeedIds.Admin, CourseId = PythonCourse, CreatedAt = T0 });
        // Manual progress on a lesson with a problem does not count without AC.
        db.LessonProgress.Add(new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson2 });
        db.Submissions.AddRange(
            Submission(SeedIds.Learner, SeedIds.HelloProblem, SubmissionStatus.Done, Verdict.AC, T0.AddHours(1)),
            Submission(SeedIds.Learner, SeedIds.Sum2Problem, SubmissionStatus.Done, Verdict.WA, T0.AddHours(2)),
            // Newer, but PALIN belongs to the Python course only.
            Submission(SeedIds.Learner, PalinProblem, SubmissionStatus.Done, Verdict.AC, T0.AddHours(3)),
            Submission(Minh, EvenOddProblem, SubmissionStatus.Pending, null, T0.AddHours(1)));
        await db.SaveChangesAsync(ct);

        var learners = await Service(db, FakeCurrentUser.Admin).GetLearnersAsync(SeedIds.CppCourse, ct);

        Assert.Equal([SeedIds.Learner, Minh, Linh], learners.Select(l => l.UserId));
        Assert.All(learners, l => Assert.Equal(5, l.TotalLessons));

        var learner = learners[0];
        Assert.Equal("learner@bkcode.vn", learner.Email);
        Assert.Equal(T0, learner.EnrolledAt);
        Assert.Equal(1, learner.CompletedLessons);
        Assert.Equal(20, learner.ProgressPercent);
        Assert.Equal(new("SUM2", Verdict.WA, T0.AddHours(2)), learner.LastSubmission);

        Assert.Equal(0, learners[1].CompletedLessons);
        Assert.Equal(new("EVENODD", null, T0.AddHours(1)), learners[1].LastSubmission);

        Assert.Equal(0, learners[2].ProgressPercent);
        Assert.Null(learners[2].LastSubmission);

        var ownerView = await Service(db, FakeCurrentUser.Author).GetLearnersAsync(SeedIds.CppCourse, ct);
        Assert.Equal(learners, ownerView);
    }

    [Fact]
    public async Task GetLearners_ReturnsEmpty_WhenNobodyEnrolled()
    {
        await using var db = await TestDb.CreateSeededAsync();

        Assert.Empty(await Service(db, FakeCurrentUser.Author).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }

    private static Submission Submission(Guid userId, Guid problemId, SubmissionStatus status, Verdict? verdict, DateTime createdAt) => new()
    {
        UserId = userId,
        ProblemId = problemId,
        Language = ProgrammingLanguage.Cpp,
        SourceCode = "int main() {}",
        Status = status,
        Verdict = verdict,
        CreatedAt = createdAt,
    };
}
