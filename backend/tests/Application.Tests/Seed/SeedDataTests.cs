// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ đếm bài tập và test

using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Seed;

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
    public async Task Seed_LoadsAllDemoData()
    {
        await using var db = await TestDb.CreateSeededAsync();

        Assert.Equal(6, await db.Users.CountAsync());
        Assert.Equal(3, await db.Courses.CountAsync());
        Assert.Equal(6, await db.Chapters.CountAsync());
        Assert.Equal(8, await db.Lessons.CountAsync());
    }
}
