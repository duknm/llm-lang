// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Auth;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;
using Npgsql;

namespace Llm.Application.Tests.Auth;

/// <summary>
/// Deleting accounts, and two changes of one account at the same time: the second one comes just before the first is
/// saved. The in-memory database has the concurrency token but no foreign keys, so those errors are made up here.
/// </summary>
public class AccountRaceTests
{
    private const string Email = "learner@example.com";
    private const string OldPassword = "Learner@123";
    private const string NewPassword = "New-secret-1234";
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly PasswordHasher<User> Hasher = new();

    private static AuthService Service(AppDbContext db, FakeCurrentUser? caller = null) => new(
        db, Hasher, new JwtTokenGenerator(Options.Create(new JwtOptions { Secret = new string('k', 32) }), TimeProvider.System),
        caller ?? FakeCurrentUser.Guest);
    private static AuthService AsAdmin(AppDbContext db) => Service(db, FakeCurrentUser.Admin);
    private static Task<AuthResponse> LoginAsync(AppDbContext db, string password) => Service(db).LoginAsync(new(Email, password), Ct);

    /// <summary>Two contexts on one database: `db`, where `meanwhile` runs just before its first save, and `other`.</summary>
    private static async Task<(AppDbContext Db, AppDbContext Other)> RaceAsync(params Func<AppDbContext, Task>[] meanwhile)
    {
        var options = await TestDb.SeededOptionsAsync();
        var other = new AppDbContext(options.Options, TimeProvider.System);
        var interceptors = meanwhile.Select(IInterceptor (action) => new BeforeFirstSave(() => action(other)));
        return (new AppDbContext(options.AddInterceptors(interceptors).Options, TimeProvider.System), other);
    }

    private static Task<User> LearnerAsync(AppDbContext db) => db.Users.AsNoTracking().SingleAsync(u => u.Id == SeedIds.Learner);
    private static bool Matches(User user, string password) =>
        Hasher.VerifyHashedPassword(user, user.PasswordHash, password) != PasswordVerificationResult.Failed;

    /// <summary>As if hashed long ago: the next login wants to hash the password again.</summary>
    private static async Task AgeHashAsync(AppDbContext db)
    {
        var user = await db.Users.SingleAsync(u => u.Id == SeedIds.Learner);
        user.PasswordHash = new PasswordHasher<User>(Options.Create(new PasswordHasherOptions { IterationCount = 1000 })).HashPassword(user, OldPassword);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    private static Task AddCourseAsync(AppDbContext db, Guid ownerId)
    {
        db.Courses.Add(new Course { Slug = $"new-{Guid.NewGuid():N}", Title = "New", OwnerId = ownerId });
        return db.SaveChangesAsync();
    }

    internal static Exception ForeignKeyError() =>
        new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));

    [Fact]
    public async Task Login_HashesAgainWithoutSigningOut()
    {
        var (db, other) = await RaceAsync();
        await AgeHashAsync(other);
        var before = await LearnerAsync(other);

        await LoginAsync(db, OldPassword);

        var after = await LearnerAsync(other);
        Assert.NotEqual(before.PasswordHash, after.PasswordHash);
        Assert.True(Matches(after, OldPassword));
        Assert.Equal(0, after.SessionVersion);
    }

    [Fact]
    public async Task Login_ThatHashesAgain_NeverBringsTheOldPasswordBack()
    {
        var (db, other) = await RaceAsync(o => AsAdmin(o).ResetPasswordAsync(SeedIds.Learner, new(NewPassword), Ct));
        await AgeHashAsync(other);

        await Assert.ThrowsAsync<UnauthorizedException>(() => LoginAsync(db, OldPassword));

        var after = await LearnerAsync(other);
        Assert.True(Matches(after, NewPassword));
        Assert.Equal(1, after.SessionVersion);
    }

    [Fact]
    public async Task TwoResets_BothRaiseTheSessionVersion()
    {
        var (db, other) = await RaceAsync(o => AsAdmin(o).ResetPasswordAsync(SeedIds.Learner, new("the-first-one"), Ct));

        await AsAdmin(db).ResetPasswordAsync(SeedIds.Learner, new(NewPassword), Ct);

        var after = await LearnerAsync(other);
        Assert.True(Matches(after, NewPassword));
        Assert.Equal(2, after.SessionVersion);
    }

    [Fact]
    public async Task ChangingARole_KeepsAPasswordResetMeanwhile_AndIsA404WhenTheAccountIsGone()
    {
        var (db, other) = await RaceAsync(o => AsAdmin(o).ResetPasswordAsync(SeedIds.Learner, new(NewPassword), Ct));
        await AsAdmin(db).UpdateRoleAsync(SeedIds.Learner, new(UserRole.Author), Ct);
        var after = await LearnerAsync(other);
        Assert.Equal((UserRole.Author, 1, true), (after.Role, after.SessionVersion, Matches(after, NewPassword)));

        (db, _) = await RaceAsync(o => AsAdmin(o).DeleteUserAsync(SeedIds.Learner, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => AsAdmin(db).UpdateRoleAsync(SeedIds.Learner, new(UserRole.Author), Ct));
    }

    [Fact]
    public async Task ChangingOnesPassword_IsAConflict_WhenItWasResetMeanwhile()
    {
        var (db, other) = await RaceAsync(o => AsAdmin(o).ResetPasswordAsync(SeedIds.Learner, new(NewPassword), Ct));

        var error = await Assert.ThrowsAsync<ConflictException>(() =>
            Service(db, FakeCurrentUser.Learner).ChangeMyPasswordAsync(new(OldPassword, "my-own-choice"), Ct));

        Assert.Equal(ErrorMessages.PasswordChangeConflict, error.Message);
        var after = await LearnerAsync(other);
        Assert.True(Matches(after, NewPassword));
        Assert.Equal(1, after.SessionVersion);
    }

    [Fact]
    public async Task ChangingOnesPassword_IsNotLoggedIn_WhenTheAccountWasDeletedMeanwhile()
    {
        var (db, _) = await RaceAsync(o => AsAdmin(o).DeleteUserAsync(SeedIds.Learner, Ct));

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            Service(db, FakeCurrentUser.Learner).ChangeMyPasswordAsync(new(OldPassword, NewPassword), Ct));
    }

    [Fact]
    public async Task Delete_GivesTheCoursesToTheAdmin_AlsoOfSomeoneWhoIsNoLongerAnAuthor()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var before = await db.Courses.AsNoTracking().OrderBy(c => c.Id).ToListAsync();
        var owned = before.Where(c => c.OwnerId == SeedIds.Author).Select(c => c.Id).ToList();
        Assert.NotEmpty(owned);
        // Enrolled in a course that is about to be theirs: the owner is not a learner of the class.
        var enrolledBefore = await db.Enrollments.CountAsync(e => e.CourseId == SeedIds.CppCourse);
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Admin, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        var classBefore = await new CourseProgressService(db, FakeCurrentUser.Admin).GetLearnersAsync(SeedIds.CppCourse, Ct);
        Assert.Equal(enrolledBefore + 1, classBefore.Total);
        await AsAdmin(db).UpdateRoleAsync(SeedIds.Author, new(UserRole.Learner), Ct);
        db.ChangeTracker.Clear();

        await AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct);

        db.ChangeTracker.Clear();
        Assert.False(await db.Users.AnyAsync(u => u.Id == SeedIds.Author));
        var after = await db.Courses.AsNoTracking().OrderBy(c => c.Id).ToListAsync();
        Assert.Equal(
            before.Select(c => (c.Id, owned.Contains(c.Id) ? SeedIds.Admin : c.OwnerId, c.Slug, c.Status, c.Visibility, c.InviteCode)),
            after.Select(c => (c.Id, c.OwnerId, c.Slug, c.Status, c.Visibility, c.InviteCode)));

        var progress = new CourseProgressService(db, FakeCurrentUser.Admin);
        var learners = await progress.GetLearnersAsync(SeedIds.CppCourse, Ct);
        Assert.Equal(enrolledBefore, learners.Total);
        Assert.DoesNotContain(learners.Learners, l => l.UserId == SeedIds.Admin);
        Assert.Equal(enrolledBefore, (await progress.GetQuizzesAsync(SeedIds.CppCourse, Ct)).LearnerCount);
    }

    [Fact]
    public async Task Delete_TriesAgain_WhenThePersonCreatesACourseMeanwhile()
    {
        var (db, other) = await RaceAsync(async o =>
        {
            await AddCourseAsync(o, SeedIds.Author);
            throw ForeignKeyError();
        });
        var count = await other.Courses.CountAsync(c => c.OwnerId == SeedIds.Author);

        await AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct);

        Assert.False(await other.Users.AsNoTracking().AnyAsync(u => u.Id == SeedIds.Author));
        Assert.Equal(count + 1, await other.Courses.AsNoTracking().CountAsync(c => c.OwnerId == SeedIds.Admin));
    }

    [Fact]
    public async Task Delete_IsAConflict_AndChangesNothing_WhenItFailsTwice()
    {
        Task FailAsync(AppDbContext _) => throw ForeignKeyError();
        var (db, other) = await RaceAsync(FailAsync, FailAsync);
        var owned = await other.Courses.CountAsync(c => c.OwnerId == SeedIds.Author);

        var error = await Assert.ThrowsAsync<ConflictException>(() => AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct));

        Assert.Equal(ErrorMessages.UserDeleteConflict, error.Message);
        Assert.True(await other.Users.AnyAsync(u => u.Id == SeedIds.Author));
        Assert.Equal(owned, await other.Courses.CountAsync(c => c.OwnerId == SeedIds.Author));
    }

    [Fact]
    public async Task Delete_GoesOn_WhenThePasswordChangesOrACourseGoesMeanwhile_AndIsA404WhenTheAccountIsGone()
    {
        var (db, other) = await RaceAsync(o => AsAdmin(o).ResetPasswordAsync(SeedIds.Author, new(NewPassword), Ct));
        await AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct);
        Assert.False(await other.Users.AsNoTracking().AnyAsync(u => u.Id == SeedIds.Author));

        (db, other) = await RaceAsync(o => o.Courses.Where(c => c.Id == SeedIds.CppCourse).ToListAsync().ContinueWith(t =>
        {
            o.Courses.RemoveRange(t.Result);
            return o.SaveChangesAsync();
        }).Unwrap());
        await AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct);
        Assert.False(await other.Users.AsNoTracking().AnyAsync(u => u.Id == SeedIds.Author));

        (db, _) = await RaceAsync(o => AsAdmin(o).DeleteUserAsync(SeedIds.Author, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => AsAdmin(db).DeleteUserAsync(SeedIds.Author, Ct));
    }
}
