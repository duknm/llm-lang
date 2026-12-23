// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm ca đặt thiếu biến Bootstrap và ca hai instance cùng tạo Admin
// 2026-12-23: tạo file, kiểm tra tạo Admin đầu tiên từ cấu hình

using Llm.Application.Auth;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Llm.Application.Tests.Auth;

public class AdminBootstrapperTests
{
    private const string Email = "owner@example.com";
    private const string Password = "a-long-test-password";

    private static Task RunAsync(
        AppDbContext db, string? email, string? password, ILogger<AdminBootstrapper>? logger = null)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            [AdminBootstrapper.EmailKey] = email,
            [AdminBootstrapper.PasswordKey] = password,
        }).Build();
        return new AdminBootstrapper(db, new PasswordHasher<User>(), config, logger ?? NullLogger<AdminBootstrapper>.Instance)
            .EnsureAdminAsync(CancellationToken.None);
    }

    [Fact]
    public async Task EnsureAdmin_CreatesAdminOnce_WhenRunTwice()
    {
        await using var db = TestDb.CreateEmpty();

        await RunAsync(db, " Owner@Example.com ", Password);
        await RunAsync(db, "second@example.com", Password);

        var admin = Assert.Single(await db.Users.ToListAsync());
        Assert.Equal(Email, admin.Email);
        Assert.Equal(UserRole.Admin, admin.Role);
        Assert.Equal(PasswordVerificationResult.Success,
            new PasswordHasher<User>().VerifyHashedPassword(admin, admin.PasswordHash, Password));
    }

    [Theory]
    [InlineData(Email, "11-chars-pw")]
    [InlineData("not-an-email", Password)]
    [InlineData(null, Password)]
    [InlineData(Email, null)]
    [InlineData(Email, "")]
    public async Task EnsureAdmin_CreatesNothing_WhenConfigMissingOrInvalid(string? email, string? password)
    {
        await using var db = TestDb.CreateEmpty();

        await RunAsync(db, email, password);

        Assert.Empty(await db.Users.ToListAsync());
    }

    [Theory]
    [InlineData(Email, null)]
    [InlineData(Email, "")]
    [InlineData(Email, "              ")]
    [InlineData(null, Password)]
    public async Task EnsureAdmin_WarnsToSetBoth_WhenOnlyOneIsSet(string? email, string? password)
    {
        await using var db = TestDb.CreateEmpty();
        var logger = new ListLogger<AdminBootstrapper>();

        await RunAsync(db, email, password, logger);

        Assert.Empty(await db.Users.ToListAsync());
        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.StartsWith("First admin not created: set both", entry.Message);
        AssertNoSecrets(logger);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("", "")]
    public async Task EnsureAdmin_LogsNothing_WhenNeitherIsSet(string? email, string? password)
    {
        await using var db = TestDb.CreateEmpty();
        var logger = new ListLogger<AdminBootstrapper>();

        await RunAsync(db, email, password, logger);

        Assert.Empty(logger.Entries);
    }

    [Fact]
    public async Task EnsureAdmin_LogsNothing_WhenAdminExistsAndPasswordWasRemoved()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var logger = new ListLogger<AdminBootstrapper>();

        await RunAsync(db, Email, null, logger);

        Assert.Empty(logger.Entries);
    }

    [Theory]
    [InlineData("other@example.com", UserRole.Admin, LogLevel.Information)]
    [InlineData(Email, UserRole.Learner, LogLevel.Warning)]
    public async Task EnsureAdmin_Skips_WhenAnotherInstanceWinsTheRace(string otherEmail, UserRole otherRole, LogLevel level)
    {
        var other = new User { Email = otherEmail, DisplayName = "Other", PasswordHash = "original", Role = otherRole };
        await using var db = CreateFailingOnSave(other);
        var logger = new ListLogger<AdminBootstrapper>();

        await RunAsync(db, Email, Password, logger);

        Assert.Equal(other.Id, Assert.Single(await db.Users.AsNoTracking().ToListAsync()).Id);
        Assert.Equal(level, Assert.Single(logger.Entries).Level);
        AssertNoSecrets(logger);
    }

    [Fact]
    public async Task EnsureAdmin_Rethrows_WhenSaveFailsForAnotherReason()
    {
        await using var db = CreateFailingOnSave(null);

        await Assert.ThrowsAsync<DbUpdateException>(() => RunAsync(db, Email, Password));
    }

    private static void AssertNoSecrets(ListLogger<AdminBootstrapper> logger) =>
        Assert.DoesNotContain(logger.Entries, e => e.Message.Contains(Email) || e.Message.Contains(Password));

    /// <summary>
    /// The in-memory provider does not enforce the unique email index, so the failed save is simulated:
    /// another context stores <paramref name="other"/> first, then this one throws like Postgres would.
    /// </summary>
    private static AppDbContext CreateFailingOnSave(User? other)
    {
        var name = Guid.NewGuid().ToString();
        var root = new InMemoryDatabaseRoot();
        DbContextOptionsBuilder<AppDbContext> Options() =>
            new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(name, root);
        return new AppDbContext(
            Options().AddInterceptors(new FailingSave(new AppDbContext(Options().Options, TimeProvider.System), other)).Options,
            TimeProvider.System);
    }

    private class FailingSave(AppDbContext otherInstance, User? other) : SaveChangesInterceptor
    {
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (other is not null)
            {
                otherInstance.Users.Add(other);
                await otherInstance.SaveChangesAsync(cancellationToken);
            }

            throw new DbUpdateException("Simulated save failure.");
        }
    }

    [Fact]
    public async Task EnsureAdmin_AcceptsPasswordOfExactlyMinimumLength()
    {
        await using var db = TestDb.CreateEmpty();

        await RunAsync(db, Email, new string('x', AdminBootstrapper.MinPasswordLength));

        Assert.Single(await db.Users.ToListAsync());
    }

    [Fact]
    public async Task EnsureAdmin_DoesNothing_WhenAnAdminExists()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var before = await db.Users.CountAsync();

        await RunAsync(db, Email, Password);

        Assert.Equal(before, await db.Users.CountAsync());
    }

    [Fact]
    public async Task EnsureAdmin_DoesNotPromote_WhenEmailBelongsToLearner()
    {
        await using var db = TestDb.CreateEmpty();
        db.Users.Add(new User { Email = Email, DisplayName = "Learner", PasswordHash = "original" });
        await db.SaveChangesAsync();

        await RunAsync(db, Email, Password);

        var user = Assert.Single(await db.Users.ToListAsync());
        Assert.Equal(UserRole.Learner, user.Role);
        Assert.Equal("original", user.PasswordHash);
    }
}
