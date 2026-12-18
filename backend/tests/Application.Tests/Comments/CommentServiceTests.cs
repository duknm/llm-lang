using CodeForge.Application.Comments;
using CodeForge.Application.Comments.Dtos;
using CodeForge.Application.Comments.Validators;
using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Judging;
using CodeForge.Application.Problems;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Comments;

public class CommentServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    // Seed: SUM2 is owned by Author; Minh is a second learner.
    private static readonly FakeCurrentUser Minh = new(Guid.Parse("10000000-0000-0000-0000-000000000004"), UserRole.Learner);

    [Fact]
    public async Task List_IsOpenForGuests_NewestFirst_WithWriterInfo()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var older = await AddCommentAsync(db, SeedIds.Learner, "Cũ hơn", new DateTime(2026, 12, 9, 0, 0, 0, DateTimeKind.Utc));
        var newer = await AddCommentAsync(db, SeedIds.Author, "Mới hơn", new DateTime(2026, 12, 10, 0, 0, 0, DateTimeKind.Utc));

        var list = await new CommentService(db, FakeCurrentUser.Guest).ListAsync("sum2", Ct);

        Assert.Equal([newer, older], list.Select(c => c.Id));
        Assert.All(list, c => Assert.False(c.CanDelete));
        Assert.All(list, c => Assert.Equal(SeedIds.Sum2Problem, c.ProblemId));
        var learnerComment = list[1];
        Assert.Equal(SeedIds.Learner, learnerComment.UserId);
        Assert.Equal(UserRole.Learner, learnerComment.UserRole);
        Assert.Equal(await DisplayNameAsync(db, SeedIds.Learner), learnerComment.UserDisplayName);
        Assert.Equal("Cũ hơn", learnerComment.Content);
    }

    [Fact]
    public async Task List_CanDelete_ForWriterAdminAndProblemOwnerOnly()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await AddCommentAsync(db, SeedIds.Learner, "Bình luận của Learner");

        async Task<bool> CanDelete(FakeCurrentUser user) =>
            (await new CommentService(db, user).ListAsync("SUM2", Ct)).Single().CanDelete;

        Assert.True(await CanDelete(FakeCurrentUser.Learner));
        Assert.True(await CanDelete(FakeCurrentUser.Admin));
        Assert.True(await CanDelete(FakeCurrentUser.Author));
        Assert.False(await CanDelete(Minh));
        Assert.False(await CanDelete(FakeCurrentUser.Author2));
    }

    [Fact]
    public async Task Create_StoresTrimmedContent_AndReturnsIt()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var created = await new CommentService(db, FakeCurrentUser.Learner)
            .CreateAsync("sum2", new CreateCommentRequest("  \n Xin gợi ý với ạ \t"), Ct);

        Assert.Equal("Xin gợi ý với ạ", created.Content);
        Assert.Equal(SeedIds.Sum2Problem, created.ProblemId);
        Assert.Equal(SeedIds.Learner, created.UserId);
        Assert.Equal(UserRole.Learner, created.UserRole);
        Assert.Equal(await DisplayNameAsync(db, SeedIds.Learner), created.UserDisplayName);
        Assert.True(created.CanDelete);
        Assert.NotEqual(default, created.CreatedAt);

        var stored = await db.ProblemComments.SingleAsync();
        Assert.Equal(created.Id, stored.Id);
        Assert.Equal("Xin gợi ý với ạ", stored.Content);
    }

    [Fact]
    public async Task Create_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            new CommentService(db, FakeCurrentUser.Guest).CreateAsync("SUM2", new CreateCommentRequest("Chào"), Ct));
        Assert.Empty(db.ProblemComments);
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData(" \n\t ", false)]
    [InlineData("a", true)]
    public void Validator_RejectsEmptyContent(string? content, bool valid)
    {
        var result = new CreateCommentRequestValidator().Validate(new CreateCommentRequest(content));

        Assert.Equal(valid, result.IsValid);
        if (!valid)
            Assert.Equal("Nội dung bình luận không được để trống.", result.Errors.Single().ErrorMessage);
    }

    [Fact]
    public void Validator_Allows2000CharactersAfterTrim_AndRejects2001()
    {
        var validator = new CreateCommentRequestValidator();
        var max = new string('x', CreateCommentRequestValidator.MaxContentLength);

        Assert.Equal(2000, CreateCommentRequestValidator.MaxContentLength);
        Assert.True(validator.Validate(new CreateCommentRequest($"   {max}\n\n")).IsValid);

        var tooLong = validator.Validate(new CreateCommentRequest(max + "x"));
        Assert.False(tooLong.IsValid);
        Assert.Equal("Bình luận tối đa 2000 ký tự.", tooLong.Errors.Single().ErrorMessage);
    }

    [Fact]
    public async Task Delete_IsAllowedForWriterAdminAndProblemOwner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        foreach (var user in new[] { FakeCurrentUser.Learner, FakeCurrentUser.Admin, FakeCurrentUser.Author })
        {
            var id = await AddCommentAsync(db, SeedIds.Learner, "Sẽ bị xóa");
            await new CommentService(db, user).DeleteAsync(id, Ct);
            Assert.False(await db.ProblemComments.AnyAsync(c => c.Id == id));
        }
    }

    [Fact]
    public async Task Delete_ThrowsForbidden_ForOtherUsers_AndNotFound_ForUnknownId()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var id = await AddCommentAsync(db, SeedIds.Learner, "Của Learner");

        var error = await Assert.ThrowsAsync<ForbiddenException>(() => new CommentService(db, Minh).DeleteAsync(id, Ct));
        Assert.Equal(ErrorMessages.CommentDeleteForbidden, error.Message);
        await Assert.ThrowsAsync<ForbiddenException>(() => new CommentService(db, FakeCurrentUser.Author2).DeleteAsync(id, Ct));
        await Assert.ThrowsAsync<UnauthorizedException>(() => new CommentService(db, FakeCurrentUser.Guest).DeleteAsync(id, Ct));

        var notFound = await Assert.ThrowsAsync<NotFoundException>(() =>
            new CommentService(db, FakeCurrentUser.Admin).DeleteAsync(Guid.NewGuid(), Ct));
        Assert.Equal(ErrorMessages.CommentNotFound, notFound.Message);
        Assert.True(await db.ProblemComments.AnyAsync(c => c.Id == id));
    }

    [Fact]
    public async Task HiddenProblem_IsNotFound_ForLearners_ButWorksForOwner()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var problem = await db.Problems.SingleAsync(p => p.Id == SeedIds.Sum2Problem);
        problem.IsPublic = false;
        await db.SaveChangesAsync();
        var learner = new CommentService(db, FakeCurrentUser.Learner);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => learner.ListAsync("SUM2", Ct));
        Assert.Equal(ErrorMessages.ProblemNotFound, error.Message);
        await Assert.ThrowsAsync<NotFoundException>(() => learner.CreateAsync("SUM2", new CreateCommentRequest("Chào"), Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => learner.ListAsync("KHONGCO", Ct));

        var owner = new CommentService(db, FakeCurrentUser.Author);
        await owner.CreateAsync("SUM2", new CreateCommentRequest("Ghi chú của tác giả"), Ct);
        Assert.Single(await owner.ListAsync("SUM2", Ct));
    }

    [Fact]
    public async Task CommentCount_IsCountedInProblemDetailAndManageList()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var first = await AddCommentAsync(db, SeedIds.Learner, "Một");
        await AddCommentAsync(db, SeedIds.Author, "Hai");
        await AddCommentAsync(db, SeedIds.Learner, "Ở bài khác", problemId: SeedIds.HelloProblem);

        async Task<(int Detail, int Manage)> CountsAsync()
        {
            var detail = await new ProblemService(db, FakeCurrentUser.Learner).GetByCodeAsync("SUM2", null, Ct);
            var manage = await new ProblemManageService(db, FakeCurrentUser.Author, new RecordingJudge(new JudgeExecution(null, [])))
                .ListAsync(Ct);
            return (detail.CommentCount, manage.Single(p => p.Id == SeedIds.Sum2Problem).CommentCount);
        }

        Assert.Equal((2, 2), await CountsAsync());
        Assert.Equal(0, (await new ProblemService(db, FakeCurrentUser.Learner).GetByCodeAsync("EVENODD", null, Ct)).CommentCount);

        await new CommentService(db, FakeCurrentUser.Learner).DeleteAsync(first, Ct);
        Assert.Equal((1, 1), await CountsAsync());
    }

    private static async Task<Guid> AddCommentAsync(AppDbContext db, Guid userId, string content,
        DateTime? createdAt = null, Guid? problemId = null)
    {
        var comment = new ProblemComment
        {
            ProblemId = problemId ?? SeedIds.Sum2Problem,
            UserId = userId,
            Content = content,
            CreatedAt = createdAt ?? default,
        };
        db.ProblemComments.Add(comment);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return comment.Id;
    }

    private static Task<string> DisplayNameAsync(AppDbContext db, Guid userId) =>
        db.Users.Where(u => u.Id == userId).Select(u => u.DisplayName).SingleAsync();
}
