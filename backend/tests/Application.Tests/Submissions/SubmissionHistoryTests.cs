using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Submissions;
using CodeForge.Application.Submissions.Dtos;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Submissions;

public class SubmissionHistoryTests
{
    [Fact]
    public async Task List_CombinesProblemAndUserFiltersAndKeepsNewestFirstAcrossPages()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var mine = CreateSubmission(SeedIds.Learner, SeedIds.Sum2Problem, 1);
        var other = CreateSubmission(SeedIds.Author2, SeedIds.Sum2Problem, 2);
        db.Submissions.AddRange(mine, other, CreateSubmission(SeedIds.Learner, SeedIds.HelloProblem, 0));
        await db.SaveChangesAsync(ct);
        var service = new SubmissionService(db, FakeCurrentUser.Learner);

        var firstPage = await service.ListAsync(new SubmissionQuery { Problem = " sum ", PageSize = 1 }, ct);
        var newest = Assert.Single(firstPage.Items);
        Assert.Equal(2, firstPage.Total);
        Assert.Equal(other.Id, newest.Id);
        Assert.False(newest.CanViewDetail);
        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(other.Id, ct));

        var secondPage = await service.ListAsync(new SubmissionQuery { Problem = "SUM", PageSize = 1, Page = 2 }, ct);
        var oldest = Assert.Single(secondPage.Items);
        Assert.Equal(mine.Id, oldest.Id);
        Assert.True(oldest.CanViewDetail);
        Assert.Equal(mine.SourceCode, (await service.GetAsync(mine.Id, ct)).SourceCode);

        var mineOnly = await service.ListAsync(new SubmissionQuery { OnlyMine = true, User = SeedIds.Author2 }, ct);
        Assert.Equal(2, mineOnly.Total);
        Assert.All(mineOnly.Items, item => Assert.Equal(SeedIds.Learner, item.UserId));
        var otherOnly = await service.ListAsync(new SubmissionQuery { Problem = "SUM", User = SeedIds.Author2 }, ct);
        Assert.Equal(other.Id, Assert.Single(otherOnly.Items).Id);
        var beyondLast = await service.ListAsync(new SubmissionQuery { Page = int.MaxValue }, ct);
        Assert.Empty(beyondLast.Items);
        Assert.Equal(3, beyondLast.Total);
    }

    [Fact]
    public async Task List_HidesPrivateProblemsFromUnrelatedUsersAndPreservesEditorAccess()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var privateProblem = await db.Problems.SingleAsync(problem => problem.Id == SeedIds.Sum2Problem, ct);
        privateProblem.IsPublic = false;
        var submission = CreateSubmission(SeedIds.Learner, SeedIds.Sum2Problem, 0);
        db.Submissions.Add(submission);
        await db.SaveChangesAsync(ct);

        var unrelated = new SubmissionService(db, FakeCurrentUser.Author2);
        Assert.Empty((await unrelated.ListAsync(new SubmissionQuery(), ct)).Items);
        await Assert.ThrowsAsync<NotFoundException>(() => unrelated.GetAsync(submission.Id, ct));

        foreach (var viewer in new[] { FakeCurrentUser.Learner, FakeCurrentUser.Author, FakeCurrentUser.Admin })
        {
            var service = new SubmissionService(db, viewer);
            Assert.True(Assert.Single((await service.ListAsync(new SubmissionQuery(), ct)).Items).CanViewDetail);
            Assert.Equal(submission.Id, (await service.GetAsync(submission.Id, ct)).Id);
        }
    }

    private static Submission CreateSubmission(Guid userId, Guid problemId, int minute) =>
        new()
        {
            UserId = userId,
            ProblemId = problemId,
            SourceCode = "print(8)",
            Language = ProgrammingLanguage.Python,
            Status = SubmissionStatus.Done,
            Verdict = Verdict.AC,
            CreatedAt = new DateTime(2026, 12, 1, 0, minute, 0, DateTimeKind.Utc),
        };
}
