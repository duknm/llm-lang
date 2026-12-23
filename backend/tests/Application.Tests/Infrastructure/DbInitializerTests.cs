// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm test bỏ qua mọi bước khi còn migration chưa áp
// 2026-12-23: kiểm tra dữ liệu tham chiếu có ở Production
// 2026-12-23: tạo file, kiểm tra dữ liệu mẫu chỉ có ở Development

using Llm.Application.Auth;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.ReferenceData;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql.EntityFrameworkCore.PostgreSQL.Migrations.Internal;

namespace Llm.Application.Tests.Infrastructure;

public class DbInitializerTests
{
    private static Task InitializeAsync(AppDbContext db, string environment, Dictionary<string, string?> settings, ILogger<DbInitializer>? logger = null)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var hasher = new PasswordHasher<User>();
        return new DbInitializer(
            db,
            new ReferenceDataLoader(db, NullLogger<ReferenceDataLoader>.Instance),
            new DbSeeder(db, hasher, NullLogger<DbSeeder>.Instance),
            new AdminBootstrapper(db, hasher, config, NullLogger<AdminBootstrapper>.Instance),
            new FakeHostEnvironment(environment),
            config,
            logger ?? NullLogger<DbInitializer>.Instance).InitializeAsync(CancellationToken.None);
    }

    [Fact]
    public async Task Initialize_InProductionWithAutoMigrate_AddsReferenceDataButNoDemoData()
    {
        await using var db = TestDb.CreateEmpty();

        await InitializeAsync(db, Environments.Production, new() { ["Database:AutoMigrate"] = "true" });

        Assert.Empty(await db.Users.ToListAsync());
        Assert.Empty(await db.Courses.ToListAsync());
        Assert.Equal(2, await db.Languages.CountAsync());
        Assert.Equal(294, await db.Words.CountAsync());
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
    public async Task Initialize_WithPendingMigrations_SkipsReferenceDataAndAdmin_WithOneWarning()
    {
        // Nothing listens on this port: loading reference data or looking for an admin would throw.
        await using var db = new AppDbContext(
            new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql("Host=127.0.0.1;Port=1;Database=unused;Timeout=1")
                .UseSnakeCaseNamingConvention()
                .ReplaceService<IHistoryRepository, NothingApplied>()
                .Options,
            TimeProvider.System);
        var logger = new ListLogger<DbInitializer>();

        await InitializeAsync(db, Environments.Production, new()
        {
            [AdminBootstrapper.EmailKey] = "owner@example.com",
            [AdminBootstrapper.PasswordKey] = "a-long-test-password",
        }, logger);

        var (level, message) = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, level);
        Assert.Contains("pending migrations", message);
        Assert.Contains("Database__AutoMigrate", message);
    }

#pragma warning disable EF1001 // The only way to fake "no migration applied" without a PostgreSQL server.
    private sealed class NothingApplied(HistoryRepositoryDependencies dependencies) : NpgsqlHistoryRepository(dependencies)
    {
        public override Task<IReadOnlyList<HistoryRow>> GetAppliedMigrationsAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<HistoryRow>>([]);
    }
#pragma warning restore EF1001

    [Fact]
    public async Task Initialize_InDevelopment_SeedsDemoData()
    {
        await using var db = TestDb.CreateEmpty();

        await InitializeAsync(db, Environments.Development, []);

        Assert.Equal(SeedData.Users().Count, await db.Users.CountAsync());
        Assert.Equal(SeedData.Courses().Count, await db.Courses.CountAsync());
    }
}
