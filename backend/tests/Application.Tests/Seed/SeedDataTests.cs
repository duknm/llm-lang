using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Seed;

public class SeedDataTests
{
    [Fact]
    public async Task Seed_StoresHashedPasswordsThatVerify()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var hasher = new PasswordHasher<User>();

        foreach (var (seedUser, password) in SeedData.Users())
        {
            var stored = await db.Users.SingleAsync(u => u.Email == seedUser.Email);
            Assert.NotEqual(password, stored.PasswordHash);
            Assert.NotEqual(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(stored, stored.PasswordHash, password));
        }
    }

    [Fact]
    public async Task Seed_LoadsAllFrontendDemoData()
    {
        await using var db = await TestDb.CreateSeededAsync();

        Assert.Equal(6, await db.Users.CountAsync());
        Assert.Equal(3, await db.Courses.CountAsync());
        Assert.Equal(6, await db.Chapters.CountAsync());
        Assert.Equal(8, await db.Lessons.CountAsync());
        Assert.Equal(7, await db.Problems.CountAsync());
        Assert.Equal(27, await db.TestCases.CountAsync());
    }
}
