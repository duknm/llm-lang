// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, kiểm tra dữ liệu mẫu chỉ có ở Development

using Llm.Application.Auth;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;

namespace Llm.Application.Tests.Infrastructure;

public class DbInitializerTests
{
    private static Task InitializeAsync(AppDbContext db, string environment, Dictionary<string, string?> settings)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var hasher = new PasswordHasher<User>();
        return new DbInitializer(
            db,
            new DbSeeder(db, hasher, NullLogger<DbSeeder>.Instance),
            new AdminBootstrapper(db, hasher, config, NullLogger<AdminBootstrapper>.Instance),
            new FakeHostEnvironment(environment),
            config).InitializeAsync(CancellationToken.None);
    }

    [Fact]
    public async Task Initialize_InProductionWithAutoMigrate_AddsNoDemoData()
    {
        await using var db = TestDb.CreateEmpty();

        await InitializeAsync(db, Environments.Production, new() { ["Database:AutoMigrate"] = "true" });

        Assert.Empty(await db.Users.ToListAsync());
        Assert.Empty(await db.Courses.ToListAsync());
    }

    [Fact]
    public async Task Initialize_InProductionWithBootstrap_AddsOnlyTheAdmin()
    {
        await using var db = TestDb.CreateEmpty();

        await InitializeAsync(db, Environments.Production, new()
        {
            ["Database:AutoMigrate"] = "true",
            [AdminBootstrapper.EmailKey] = "owner@example.com",
            [AdminBootstrapper.PasswordKey] = "a-long-test-password",
        });

        var user = Assert.Single(await db.Users.ToListAsync());
        Assert.Equal(UserRole.Admin, user.Role);
        Assert.Empty(await db.Courses.ToListAsync());
    }

    [Fact]
    public async Task Initialize_InDevelopment_SeedsDemoData()
    {
        await using var db = TestDb.CreateEmpty();

        await InitializeAsync(db, Environments.Development, []);

        Assert.Equal(SeedData.Users().Count, await db.Users.CountAsync());
        Assert.Equal(SeedData.Courses().Count, await db.Courses.CountAsync());
    }
}
