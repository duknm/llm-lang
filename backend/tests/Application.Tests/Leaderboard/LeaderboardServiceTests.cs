using CodeForge.Application.Common;
using CodeForge.Application.Leaderboard;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Tests.Leaderboard;

public class LeaderboardServiceTests
{
    [Fact]
    public async Task Get_RanksDistinctAcceptedProblemsAndKeepsRanksAcrossPages()
    {
        await using var db = await TestDb.CreateSeededAsync();
        db.Submissions.AddRange(
            SubmissionAt(SeedIds.Learner, SeedIds.HelloProblem, 1),
            SubmissionAt(SeedIds.Learner, SeedIds.Sum2Problem, 2),
            SubmissionAt(SeedIds.Learner, SeedIds.HelloProblem, 5),
            SubmissionAt(SeedIds.Author, SeedIds.HelloProblem, 1),
            SubmissionAt(SeedIds.Author, SeedIds.Sum2Problem, 3),
            SubmissionAt(SeedIds.Author2, SeedIds.HelloProblem, 1, Verdict.WA),
            SubmissionAt(SeedIds.Admin, SeedIds.HelloProblem, 1, status: SubmissionStatus.Pending));
        await db.SaveChangesAsync();
        var service = new LeaderboardService(db);

        var firstPage = await service.GetAsync(new PageQuery { PageSize = 1 }, CancellationToken.None);
        var first = Assert.Single(firstPage.Items);
        Assert.Equal(3, firstPage.Total);
        Assert.Equal(1, first.Rank);
        Assert.Equal(SeedIds.Learner, first.UserId);
        Assert.Equal(2, first.SolvedCount);
        Assert.Equal(3, first.TotalSubmissions);
        Assert.Equal(new DateTime(2026, 12, 2, 0, 0, 0, DateTimeKind.Utc), first.LastAcAt);

        var secondPage = await service.GetAsync(new PageQuery { Page = 2, PageSize = 1 }, CancellationToken.None);
        var second = Assert.Single(secondPage.Items);
        Assert.Equal(2, second.Rank);
        Assert.Equal(SeedIds.Author, second.UserId);
        Assert.Equal(2, second.SolvedCount);

        var thirdPage = await service.GetAsync(new PageQuery { Page = 3, PageSize = 1 }, CancellationToken.None);
        var third = Assert.Single(thirdPage.Items);
        Assert.Equal(SeedIds.Author2, third.UserId);
        Assert.Equal(0, third.SolvedCount);

        var emptyPage = await service.GetAsync(new PageQuery { Page = int.MaxValue }, CancellationToken.None);
        Assert.Empty(emptyPage.Items);
        Assert.Equal(3, emptyPage.Total);
    }

    private static Submission SubmissionAt(
        Guid userId, Guid problemId, int day, Verdict verdict = Verdict.AC, SubmissionStatus status = SubmissionStatus.Done) =>
        new()
        {
            UserId = userId,
            ProblemId = problemId,
            SourceCode = "int main() {}",
            Language = ProgrammingLanguage.Cpp,
            Status = status,
            Verdict = verdict,
            CreatedAt = new DateTime(2026, 12, day, 0, 0, 0, DateTimeKind.Utc),
        };
}
