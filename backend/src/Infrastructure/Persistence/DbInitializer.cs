// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, tách migrate và seed; dữ liệu mẫu chỉ có ở Development

using Llm.Application.Auth;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace Llm.Infrastructure.Persistence;

/// <summary>Prepares the database at startup: migrations, demo data, first admin.</summary>
public class DbInitializer(
    AppDbContext db,
    DbSeeder seeder,
    AdminBootstrapper bootstrapper,
    IHostEnvironment environment,
    IConfiguration config)
{
    public async Task InitializeAsync(CancellationToken ct)
    {
        var isDevelopment = environment.IsDevelopment();

        // The in-memory provider used by tests has no migrations.
        if ((isDevelopment || config.GetValue<bool>("Database:AutoMigrate")) && db.Database.IsRelational())
            await db.Database.MigrateAsync(ct);

        // Demo accounts have public passwords, so no setting can turn this on outside Development.
        // Runs before the bootstrap because the seeder only fills a database without users.
        if (isDevelopment)
            await seeder.SeedAsync(ct);

        await bootstrapper.EnsureAdminAsync(ct);
    }
}
