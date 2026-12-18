using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
using CodeForge.Infrastructure.Persistence;
using CodeForge.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace CodeForge.Application.Tests.TestSupport;

public static class TestDb
{
    /// <summary>A fresh in-memory database filled with the demo seed data.</summary>
    public static async Task<AppDbContext> CreateSeededAsync()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        var db = new AppDbContext(options, TimeProvider.System);
        await new DbSeeder(db, new PasswordHasher<User>(), NullLogger<DbSeeder>.Instance).SeedAsync(CancellationToken.None);
        db.ChangeTracker.Clear();
        return db;
    }

    public static async Task AddAcceptedSubmissionAsync(AppDbContext db, Guid userId, Guid problemId)
    {
        db.Submissions.Add(new Submission
        {
            UserId = userId,
            ProblemId = problemId,
            Language = ProgrammingLanguage.Cpp,
            SourceCode = "int main() {}",
            Status = SubmissionStatus.Done,
            Verdict = Verdict.AC,
        });
        await db.SaveChangesAsync();
    }
}
