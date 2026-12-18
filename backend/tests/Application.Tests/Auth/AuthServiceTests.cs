// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.*, email mẫu sang @example.com

using Llm.Application.Auth;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common.Exceptions;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Llm.Application.Tests.Auth;

public class AuthServiceTests
{
    private static AuthService CreateService(AppDbContext db, FakeCurrentUser? currentUser = null) =>
        new(
            db,
            new PasswordHasher<User>(),
            new JwtTokenGenerator(Options.Create(new JwtOptions { Secret = new string('k', 32) }), TimeProvider.System),
            currentUser ?? FakeCurrentUser.Guest);

    [Fact]
    public async Task UpdateRole_OnlyAdminCanGrantOrRevokeAuthor()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var admin = CreateService(db, FakeCurrentUser.Admin);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            CreateService(db, FakeCurrentUser.Author).UpdateRoleAsync(SeedIds.Learner, new(UserRole.Author), ct));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            admin.UpdateRoleAsync(SeedIds.Admin, new(UserRole.Learner), ct));
        await Assert.ThrowsAsync<BadRequestException>(() =>
            admin.UpdateRoleAsync(SeedIds.Learner, new(UserRole.Admin), ct));

        Assert.Equal(UserRole.Author, (await admin.UpdateRoleAsync(SeedIds.Learner, new(UserRole.Author), ct)).Role);
        Assert.Equal(UserRole.Learner, (await admin.UpdateRoleAsync(SeedIds.Learner, new(UserRole.Learner), ct)).Role);
    }

    [Fact]
    public async Task Register_ThrowsConflict_WhenEmailExistsIgnoringCase()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ConflictException>(() =>
            CreateService(db).RegisterAsync(new RegisterRequest(" ADMIN@example.com ", "secret123", null), CancellationToken.None));
    }

    [Fact]
    public async Task Register_CreatesLearnerWithHashedPassword()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var response = await CreateService(db).RegisterAsync(
            new RegisterRequest("New.User@Example.com", "secret123", ""), CancellationToken.None);

        Assert.Equal("new.user@example.com", response.User.Email);
        Assert.Equal("new.user", response.User.DisplayName);
        Assert.Equal(UserRole.Learner, response.User.Role);
        Assert.False(string.IsNullOrEmpty(response.AccessToken));
        var stored = await db.Users.SingleAsync(u => u.Email == "new.user@example.com");
        Assert.NotEqual("secret123", stored.PasswordHash);
    }

    [Fact]
    public async Task Login_ThrowsUnauthorized_WhenPasswordWrong()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            CreateService(db).LoginAsync(new LoginRequest("admin@example.com", "wrong-password"), CancellationToken.None));
    }

    [Fact]
    public async Task Login_ReturnsTokenAndUser_WhenCredentialsValid()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var response = await CreateService(db).LoginAsync(new LoginRequest("Admin@Example.com", "Admin@123"), CancellationToken.None);

        Assert.Equal(SeedIds.Admin, response.User.Id);
        Assert.Equal(UserRole.Admin, response.User.Role);
        Assert.False(string.IsNullOrEmpty(response.AccessToken));
    }
}
