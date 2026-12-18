// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ nạp bài tập và test

using Llm.Domain.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Llm.Infrastructure.Persistence.Seed;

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
        db.Lessons.AddRange(SeedData.Lessons());

        await db.SaveChangesAsync(ct);
        logger.LogInformation("Seeded demo data: users, courses, chapters, lessons.");
    }
}
