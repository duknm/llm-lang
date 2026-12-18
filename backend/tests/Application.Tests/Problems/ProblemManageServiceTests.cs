using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Judging;
using CodeForge.Application.Problems;
using CodeForge.Application.Problems.Dtos;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Problems;

public class ProblemManageServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly JudgeExecution NoRun = new(null, []);

    [Fact]
    public async Task List_AuthorSeesOwnProblems_AdminSeesAll_LearnerIsForbidden()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var total = await db.Problems.CountAsync();

        var mine = await Service(db, FakeCurrentUser.Author2).ListAsync(Ct);
        var all = await Service(db, FakeCurrentUser.Admin).ListAsync(Ct);

        Assert.All(mine, p => Assert.Equal(SeedIds.Author2, p.OwnerId));
        Assert.NotEmpty(mine);
        Assert.Equal(total, all.Count);
        var sum2 = Assert.Single(all, p => p.Id == SeedIds.Sum2Problem);
        Assert.Equal(await db.TestCases.CountAsync(t => t.ProblemId == SeedIds.Sum2Problem), sum2.AllTestCases.Count);
        Assert.Contains(sum2.AllTestCases, t => !t.IsSample);
        Assert.All(sum2.SampleTestCases, t => Assert.True(t.IsSample));
        await Assert.ThrowsAsync<ForbiddenException>(() => Service(db, FakeCurrentUser.Learner).ListAsync(Ct));
    }

    [Fact]
    public async Task OtherAuthor_CannotUpdateDeleteImportOrValidate()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Author2);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.SaveAsync(SeedIds.Sum2Problem, Request("SUM2"), Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(SeedIds.Sum2Problem, Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.ImportTestsAsync(SeedIds.Sum2Problem, "tests.zip", TestZipReaderTests.Zip(("1.in", "1"), ("1.out", "1")), Ct));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.ValidateAsync(SeedIds.Sum2Problem, new(ProgrammingLanguage.Cpp, "int main() {}"), Ct));
    }

    [Fact]
    public async Task Create_SetsOwnerNormalizesCodeAndOrdersTests()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var id = await Service(db, FakeCurrentUser.Author2).SaveAsync(null, Request(" new-1 ",
            [new("2", "b", false, 9), new("1", "a", true, 3)]), Ct);

        var problem = await db.Problems.Include(p => p.TestCases).SingleAsync(p => p.Id == id);
        Assert.Equal("NEW-1", problem.Code);
        Assert.Equal(SeedIds.Author2, problem.OwnerId);
        Assert.Equal([(1, "2", false), (2, "1", true)],
            problem.TestCases.OrderBy(t => t.OrderIndex).Select(t => (t.OrderIndex, t.Input, t.IsSample)));
    }

    [Fact]
    public async Task Create_ThrowsConflict_WhenCodeExistsIgnoringCase()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ConflictException>(() =>
            Service(db, FakeCurrentUser.Author).SaveAsync(null, Request("sum2"), Ct));
    }

    [Fact]
    public async Task Update_ThrowsConflict_WhenCodeBelongsToAnotherProblemIgnoringCase()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Author);

        await Assert.ThrowsAsync<ConflictException>(() => service.SaveAsync(SeedIds.HelloProblem, Request("Sum2"), Ct));

        db.ChangeTracker.Clear();
        await service.SaveAsync(SeedIds.Sum2Problem, Request("sum2"), Ct);
        Assert.Equal("SUM2", (await db.Problems.AsNoTracking().SingleAsync(p => p.Id == SeedIds.Sum2Problem)).Code);
    }

    [Fact]
    public async Task Update_KeepsTestsWhenTestCasesMissing_ReplacesThemWhenGiven()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Admin);
        var before = await db.TestCases.CountAsync(t => t.ProblemId == SeedIds.Sum2Problem);

        await service.SaveAsync(SeedIds.Sum2Problem, Request("SUM2") with { Title = "Tổng hai số" }, Ct);
        Assert.Equal(before, await db.TestCases.CountAsync(t => t.ProblemId == SeedIds.Sum2Problem));
        Assert.Equal("Tổng hai số", (await db.Problems.AsNoTracking().SingleAsync(p => p.Id == SeedIds.Sum2Problem)).Title);

        await service.SaveAsync(SeedIds.Sum2Problem, Request("SUM2", [new("1 1", "2", true, 1)]), Ct);
        var test = Assert.Single(await db.TestCases.Where(t => t.ProblemId == SeedIds.Sum2Problem).ToListAsync());
        Assert.Equal("1 1", test.Input);
    }

    [Fact]
    public async Task Update_KeepsTestIds_WhenSameTestsAreSentAgain()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var before = await Sum2TestsAsync(db);
        var resent = before.Select(t => new UpsertTestCaseRequest(t.Input + "  \r\n", t.ExpectedOutput + "\r\n", t.IsSample, 0))
            .ToList();

        await Service(db, FakeCurrentUser.Author).SaveAsync(SeedIds.Sum2Problem, Request("SUM2", resent), Ct);

        Assert.Equal(before.Select(t => t.Id), (await Sum2TestsAsync(db)).Select(t => t.Id));
    }

    [Fact]
    public async Task Update_ReplacesTests_WhenOneTestChanges()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var before = await Sum2TestsAsync(db);
        var edited = before.Select(t => new UpsertTestCaseRequest(t.Input, t.ExpectedOutput, t.IsSample, 0)).ToList();
        edited[^1] = edited[^1] with { ExpectedOutput = "42" };

        await Service(db, FakeCurrentUser.Author).SaveAsync(SeedIds.Sum2Problem, Request("SUM2", edited), Ct);

        var after = await Sum2TestsAsync(db);
        Assert.Equal(before.Count, after.Count);
        Assert.Empty(after.Select(t => t.Id).Intersect(before.Select(t => t.Id)));
        Assert.Equal("42", after[^1].ExpectedOutput);
    }

    [Fact]
    public async Task Delete_ThrowsConflict_WhenProblemIsUsedByLesson()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var error = await Assert.ThrowsAsync<ConflictException>(() =>
            Service(db, FakeCurrentUser.Author).DeleteAsync(SeedIds.Sum2Problem, Ct));
        Assert.Contains("bài học", error.Message);
        Assert.True(await db.Problems.AnyAsync(p => p.Id == SeedIds.Sum2Problem));
    }

    [Fact]
    public async Task Delete_ThrowsConflict_WhenProblemHasSubmissions()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Author);
        var id = await service.SaveAsync(null, Request("NEW"), Ct);
        await TestDb.AddAcceptedSubmissionAsync(db, SeedIds.Learner, id);

        var error = await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(id, Ct));
        Assert.Contains("bài nộp", error.Message);
    }

    [Fact]
    public async Task Delete_RemovesUnusedProblem()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Author);
        var id = await service.SaveAsync(null, Request("NEW"), Ct);

        await service.DeleteAsync(id, Ct);

        Assert.False(await db.Problems.AnyAsync(p => p.Id == id));
    }

    [Fact]
    public async Task ImportTests_ReplacesAllTestsAndMarksFirstAsSample()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var zip = TestZipReaderTests.Zip(("10.in", "x10"), ("10.out", "y10"), ("2.in", "x2"), ("2.out", "y2"));

        var result = await Service(db, FakeCurrentUser.Author).ImportTestsAsync(SeedIds.Sum2Problem, "TESTS.ZIP", zip, Ct);

        Assert.Equal(2, result.ImportedCount);
        var tests = await db.TestCases.Where(t => t.ProblemId == SeedIds.Sum2Problem).OrderBy(t => t.OrderIndex).ToListAsync();
        Assert.Equal([(1, "x2", "y2", true), (2, "x10", "y10", false)],
            tests.Select(t => (t.OrderIndex, t.Input, t.ExpectedOutput, t.IsSample)));
    }

    [Fact]
    public async Task Validate_RunsEveryTestWithProblemLimits_AndSavesNothing()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await db.Problems.Include(p => p.TestCases).AsNoTracking().SingleAsync(p => p.Id == SeedIds.Sum2Problem);
        var cases = problem.TestCases.OrderBy(t => t.OrderIndex).ToList();
        var outcomes = cases.Select(t => new JudgeCaseResult(Verdict.AC, t.ExpectedOutput + "\r\n", "", 5, 100)).ToArray();
        outcomes[^1] = new JudgeCaseResult(Verdict.AC, "wrong", "", 5, 100);
        var judge = new RecordingJudge(new JudgeExecution(null, outcomes));

        var result = await Service(db, FakeCurrentUser.Admin, judge)
            .ValidateAsync(SeedIds.Sum2Problem, new(ProgrammingLanguage.Python, "print(1)"), Ct);

        Assert.Equal(cases.Select(t => t.Input), judge.Inputs);
        Assert.Equal(problem.TimeLimitMs, judge.TimeLimitMs);
        Assert.Equal(problem.MemoryLimitKb, judge.MemoryLimitKb);
        Assert.False(result.IsValid);
        Assert.Equal(Verdict.WA, result.Verdict);
        Assert.Equal(cases.Count - 1, result.PassedCount);
        Assert.Equal(cases.Count, result.TotalCount);
        Assert.Equal(cases.Select(t => t.Id), result.TestResults.Select(r => r.TestCaseId));
        Assert.Empty(await db.Submissions.ToListAsync());
        Assert.Empty(await db.SubmissionTestResults.ToListAsync());
    }

    [Fact]
    public async Task Validate_ReturnsCompileError()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var judge = new RecordingJudge(new JudgeExecution("main.cpp: error", []));

        var result = await Service(db, FakeCurrentUser.Author, judge)
            .ValidateAsync(SeedIds.Sum2Problem, new(ProgrammingLanguage.Cpp, "broken"), Ct);

        Assert.False(result.IsValid);
        Assert.Equal(Verdict.CE, result.Verdict);
        Assert.Equal("main.cpp: error", result.CompileOutput);
        Assert.Empty(result.TestResults);
    }

    [Fact]
    public async Task Validate_ThrowsBadRequest_WhenProblemHasNoTests()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = Service(db, FakeCurrentUser.Author);
        var id = await service.SaveAsync(null, Request("NEW"), Ct);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            service.ValidateAsync(id, new(ProgrammingLanguage.Cpp, "int main() {}"), Ct));
    }

    private static ProblemManageService Service(AppDbContext db, FakeCurrentUser user, RecordingJudge? judge = null) =>
        new(db, user, judge ?? new RecordingJudge(NoRun));

    private static Task<List<Domain.Entities.TestCase>> Sum2TestsAsync(AppDbContext db) =>
        db.TestCases.AsNoTracking().Where(t => t.ProblemId == SeedIds.Sum2Problem).OrderBy(t => t.OrderIndex).ToListAsync();

    private static UpsertProblemRequest Request(string code, IReadOnlyList<UpsertTestCaseRequest>? tests = null) =>
        new(code, "Bài mới", "Đề bài", null, Difficulty.Easy, 1000, 262144, ["math"], true, tests);
}
