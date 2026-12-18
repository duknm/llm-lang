using CodeForge.Application.Abstractions;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Judging;
using CodeForge.Application.Judging.Dtos;
using CodeForge.Application.Lessons;
using CodeForge.Application.Submissions;
using CodeForge.Application.Submissions.Dtos;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Judging;

public class JudgingTests
{
    [Fact]
    public async Task Run_UsesOnlyCustomInputAndDoesNotCreateSubmission()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var judge = new FakeJudge(new JudgeExecution(null, [Success("12\n")]));
        var run = await new RunService(db, FakeCurrentUser.Learner, judge)
            .RunAsync(new RunCodeRequest(ProgrammingLanguage.Python, "print(12)", "5 7", "SUM2"), CancellationToken.None);

        Assert.Equal("5 7", Assert.Single(judge.Inputs));
        Assert.Equal("OK", run.Verdict);
        Assert.Equal("12\n", run.Stdout);
        Assert.Empty(await db.Submissions.ToListAsync());
    }

    [Fact]
    public async Task Submit_ReturnsPendingThenPersistsFirstFailureWithPrivateTestMetrics()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var service = new SubmissionService(db, FakeCurrentUser.Learner);
        var created = await service.CreateAsync(
            new CreateSubmissionRequest(SeedIds.Sum2Problem, ProgrammingLanguage.Cpp, "int main() {}"), ct);
        Assert.Equal(SubmissionStatus.Pending, created.Status);
        Assert.Equal(SubmissionStatus.Pending, (await service.GetAsync(created.Id, ct)).Status);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new SubmissionService(db, FakeCurrentUser.Author2).GetAsync(created.Id, ct));

        var cases = await db.TestCases.Where(t => t.ProblemId == SeedIds.Sum2Problem).OrderBy(t => t.OrderIndex).ToListAsync(ct);
        var outcomes = cases.Select(test => Success(test.ExpectedOutput + "  \r\n")).ToArray();
        outcomes[0] = Success("wrong output");
        outcomes[1] = new JudgeCaseResult(Verdict.TLE, "", "", 1000, 1024);
        var judge = new FakeJudge(new JudgeExecution(null, outcomes));
        var submission = await db.Submissions.SingleAsync(s => s.Id == created.Id, ct);
        submission.Status = SubmissionStatus.Judging;

        await new SubmissionJudge(db, judge).EvaluateAsync(submission, ct);
        Assert.Equal(cases.Select(t => t.Input), judge.Inputs);

        submission.Status = SubmissionStatus.Done;
        await db.SaveChangesAsync(ct);
        var details = await service.GetAsync(created.Id, ct);
        Assert.Equal(SubmissionStatus.Done, details.Status);
        Assert.Equal(Verdict.WA, details.Verdict);
        Assert.Equal(cases.Count - 2, details.PassedCount);
        Assert.Equal(Verdict.TLE, details.TestResults[1].Verdict);
        Assert.Equal(1000, details.MaxTimeMs);
        Assert.Contains(details.TestResults, result => !result.IsSample);
        Assert.Equal(created.Id, (await new SubmissionService(db, FakeCurrentUser.Admin).GetAsync(created.Id, ct)).Id);
    }

    [Fact]
    public async Task Submit_CompileFailureLeavesNoTestResults()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var service = new SubmissionService(db, FakeCurrentUser.Learner);
        var created = await service.CreateAsync(
            new CreateSubmissionRequest(SeedIds.Sum2Problem, ProgrammingLanguage.Java, "broken"), ct);
        var submission = await db.Submissions.SingleAsync(s => s.Id == created.Id, ct);
        var judge = new FakeJudge(new JudgeExecution("Main.java: lỗi biên dịch", []));

        await new SubmissionJudge(db, judge).EvaluateAsync(submission, ct);

        Assert.Equal(Verdict.CE, submission.Verdict);
        Assert.Contains("Main.java", submission.CompileOutput);
        Assert.Empty(submission.TestResults);
    }

    [Fact]
    public async Task Submit_AcceptedResultCompletesLinkedLesson()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        db.Enrollments.Add(new CodeForge.Domain.Entities.Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync(ct);
        var lessons = new LessonService(db, FakeCurrentUser.Learner);
        Assert.False((await lessons.GetAsync(SeedIds.CppLesson1, ct)).IsCompleted);

        var service = new SubmissionService(db, FakeCurrentUser.Learner);
        var created = await service.CreateAsync(
            new CreateSubmissionRequest(SeedIds.HelloProblem, ProgrammingLanguage.Python, "print('Hello, CodeForge!')"), ct);
        var submission = await db.Submissions.SingleAsync(s => s.Id == created.Id, ct);
        var outputs = await db.TestCases.Where(t => t.ProblemId == SeedIds.HelloProblem).OrderBy(t => t.OrderIndex)
            .Select(t => t.ExpectedOutput).ToListAsync(ct);
        var judge = new FakeJudge(new JudgeExecution(null, outputs.Select(Success).ToArray()));

        await new SubmissionJudge(db, judge).EvaluateAsync(submission, ct);
        submission.Status = SubmissionStatus.Done;
        await db.SaveChangesAsync(ct);

        Assert.Equal(Verdict.AC, submission.Verdict);
        Assert.True((await lessons.GetAsync(SeedIds.CppLesson1, ct)).IsCompleted);
    }

    [Theory]
    [InlineData("a  \r\nb\r\n\r\n", "a\nb", true)]
    [InlineData("  a\n", "a", false)]
    [InlineData("A", "a", false)]
    public void OutputComparer_NormalizesOnlyLineEndingsAndTrailingWhitespace(string actual, string expected, bool matches)
    {
        Assert.Equal(matches, OutputComparer.Matches(actual, expected));
    }

    private static JudgeCaseResult Success(string output) => new(Verdict.AC, output, "", 10, 1024);

    private sealed class FakeJudge(JudgeExecution execution) : IJudgeClient
    {
        public IReadOnlyList<string> Inputs { get; private set; } = [];

        public Task<JudgeExecution> ExecuteAsync(ProgrammingLanguage language, string sourceCode,
            IReadOnlyList<string> inputs, int timeLimitMs, int memoryLimitKb, CancellationToken ct)
        {
            Inputs = inputs;
            return Task.FromResult(execution);
        }
    }
}
