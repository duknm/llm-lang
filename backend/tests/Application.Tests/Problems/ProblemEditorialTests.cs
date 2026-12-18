using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Problems;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Problems;

public class ProblemEditorialTests
{
    // Seed: SUM2 (owned by Author) has an editorial, EVENODD has none.
    private static readonly Guid EvenOddProblem = Guid.Parse("50000000-0000-0000-0000-000000000003");

    [Fact]
    public async Task GetEditorial_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            new ProblemService(db, FakeCurrentUser.Guest).GetEditorialAsync("SUM2", CancellationToken.None));
    }

    [Fact]
    public async Task GetEditorial_ThrowsForbidden_WhenLearnerHasNoFinishedAc()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new ProblemService(db, FakeCurrentUser.Learner);

        var error = await Assert.ThrowsAsync<ForbiddenException>(() => service.GetEditorialAsync("SUM2", CancellationToken.None));
        Assert.Equal(ErrorMessages.EditorialLocked, error.Message);

        // A wrong answer, or an AC that is not finished yet, does not unlock it.
        db.Submissions.AddRange(
            Submission(SeedIds.Sum2Problem, SubmissionStatus.Done, Verdict.WA),
            Submission(SeedIds.Sum2Problem, SubmissionStatus.Pending, Verdict.AC),
            Submission(SeedIds.Sum2Problem, SubmissionStatus.Judging, Verdict.AC),
            // AC on another problem does not count either.
            Submission(SeedIds.HelloProblem, SubmissionStatus.Done, Verdict.AC));
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetEditorialAsync("SUM2", CancellationToken.None));
    }

    [Fact]
    public async Task GetEditorial_ReturnsEditorial_AfterFinishedAc_WithCodeInAnyCase()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await TestDb.AddAcceptedSubmissionAsync(db, SeedIds.Learner, SeedIds.Sum2Problem);
        var expected = await db.Problems.Where(p => p.Id == SeedIds.Sum2Problem).Select(p => p.EditorialMarkdown).SingleAsync();

        var editorial = await new ProblemService(db, FakeCurrentUser.Learner).GetEditorialAsync("sum2", CancellationToken.None);

        Assert.Equal("SUM2", editorial.ProblemCode);
        Assert.Equal(expected!.Trim(), editorial.EditorialMarkdown);
    }

    [Fact]
    public async Task GetEditorial_IsOpenForOwnerAndAdmin_ButNotForAnotherAuthor()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;

        Assert.Equal("SUM2", (await new ProblemService(db, FakeCurrentUser.Author).GetEditorialAsync("SUM2", ct)).ProblemCode);
        Assert.Equal("SUM2", (await new ProblemService(db, FakeCurrentUser.Admin).GetEditorialAsync("SUM2", ct)).ProblemCode);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new ProblemService(db, FakeCurrentUser.Author2).GetEditorialAsync("SUM2", ct));
    }

    [Fact]
    public async Task GetEditorial_ThrowsNotFound_WhenProblemHasNoEditorial_EvenForAdmin()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await SetEditorialAsync(db, EvenOddProblem, null);
        var ct = CancellationToken.None;

        var error = await Assert.ThrowsAsync<NotFoundException>(() =>
            new ProblemService(db, FakeCurrentUser.Admin).GetEditorialAsync("EVENODD", ct));
        Assert.Equal(ErrorMessages.EditorialNotFound, error.Message);
        await Assert.ThrowsAsync<NotFoundException>(() =>
            new ProblemService(db, FakeCurrentUser.Learner).GetEditorialAsync("EVENODD", ct));
        await Assert.ThrowsAsync<NotFoundException>(() =>
            new ProblemService(db, FakeCurrentUser.Admin).GetEditorialAsync("KHONGCO", ct));
    }

    [Fact]
    public async Task HasEditorial_MatchesEditorialEndpoint()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await SetEditorialAsync(db, EvenOddProblem, null);
        var service = new ProblemService(db, FakeCurrentUser.Admin);
        var ct = CancellationToken.None;

        Assert.True((await service.GetByCodeAsync("SUM2", null, ct)).HasEditorial);
        Assert.False((await service.GetByCodeAsync("EVENODD", null, ct)).HasEditorial);

        // Whitespace only counts as no editorial in both places.
        await SetEditorialAsync(db, EvenOddProblem, " \n\t\r\n ");
        Assert.False((await service.GetByCodeAsync("EVENODD", null, ct)).HasEditorial);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetEditorialAsync("EVENODD", ct));

        await SetEditorialAsync(db, EvenOddProblem, "\n  ## Ý tưởng\n\nXét số dư khi chia 2.\n\n");
        Assert.True((await service.GetByCodeAsync("EVENODD", null, ct)).HasEditorial);
        Assert.Equal("## Ý tưởng\n\nXét số dư khi chia 2.", (await service.GetEditorialAsync("EVENODD", ct)).EditorialMarkdown);
    }

    [Fact]
    public async Task GetEditorial_ThrowsNotFound_ForHiddenProblem_UnlessOwner()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await TestDb.AddAcceptedSubmissionAsync(db, SeedIds.Learner, SeedIds.Sum2Problem);
        var problem = await db.Problems.SingleAsync(p => p.Id == SeedIds.Sum2Problem);
        problem.IsPublic = false;
        await db.SaveChangesAsync();
        var ct = CancellationToken.None;

        var error = await Assert.ThrowsAsync<NotFoundException>(() =>
            new ProblemService(db, FakeCurrentUser.Learner).GetEditorialAsync("SUM2", ct));
        Assert.Equal(ErrorMessages.ProblemNotFound, error.Message);
        Assert.Equal("SUM2", (await new ProblemService(db, FakeCurrentUser.Author).GetEditorialAsync("SUM2", ct)).ProblemCode);
    }

    private static async Task SetEditorialAsync(AppDbContext db, Guid problemId, string? editorial)
    {
        var problem = await db.Problems.SingleAsync(p => p.Id == problemId);
        problem.EditorialMarkdown = editorial;
        await db.SaveChangesAsync();
    }

    private static Submission Submission(Guid problemId, SubmissionStatus status, Verdict? verdict) => new()
    {
        UserId = SeedIds.Learner,
        ProblemId = problemId,
        Language = ProgrammingLanguage.Cpp,
        SourceCode = "int main() {}",
        Status = status,
        Verdict = verdict,
    };
}
