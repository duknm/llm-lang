using CodeForge.Domain.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CodeForge.Infrastructure.Persistence.Seed;

/// <summary>Inserts the demo data into an empty database. Does nothing when any user exists.</summary>
public class DbSeeder(AppDbContext db, IPasswordHasher<User> hasher, ILogger<DbSeeder> logger)
{
    public async Task SeedAsync(CancellationToken ct)
    {
        if (await db.Users.AnyAsync(ct))
            return;

        foreach (var (user, password) in SeedData.Users())
        {
            user.PasswordHash = hasher.HashPassword(user, password);
            db.Users.Add(user);
        }

        db.Courses.AddRange(SeedData.Courses());
        db.Chapters.AddRange(SeedData.Chapters());
        db.Problems.AddRange(SeedData.Problems());
        db.Lessons.AddRange(SeedData.Lessons());
        db.TestCases.AddRange(SeedData.TestCases());

        await db.SaveChangesAsync(ct);
        logger.LogInformation("Seeded demo data: users, courses, chapters, lessons, problems, test cases.");
    }
}
