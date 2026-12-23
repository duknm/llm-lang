// LỊCH SỬ THAY ĐỔI
// 2026-12-23: còn migration chưa áp thì bỏ qua cả dữ liệu tham chiếu và tạo Admin đầu tiên
// 2026-12-23: nạp dữ liệu tham chiếu ở mọi môi trường
// 2026-12-23: tạo file, tách migrate và seed; dữ liệu mẫu chỉ có ở Development

using Llm.Application.Auth;
using Llm.Infrastructure.Persistence.ReferenceData;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Llm.Infrastructure.Persistence;

/// <summary>Prepares the database at startup: migrations, reference data, demo data, first admin.</summary>
public class DbInitializer(
    AppDbContext db,
    ReferenceDataLoader referenceData,
    DbSeeder seeder,
    AdminBootstrapper bootstrapper,
    IHostEnvironment environment,
    IConfiguration config,
    ILogger<DbInitializer> logger)
{
    public async Task InitializeAsync(CancellationToken ct)
    {
        var isDevelopment = environment.IsDevelopment();

        // The in-memory provider used by tests has no migrations.
        if ((isDevelopment || config.GetValue<bool>("Database:AutoMigrate")) && db.Database.IsRelational())
            await db.Database.MigrateAsync(ct);

        // Without auto-migrate the tables may be missing or outdated, so nothing below can rely on them.
        if (db.Database.IsRelational() && (await db.Database.GetPendingMigrationsAsync(ct)).Any())
        {
            logger.LogWarning(
                "Database has pending migrations: reference data and the first admin were skipped. "
                + "Set Database__AutoMigrate=true or apply the migrations, then restart.");
            return;
        }

        await referenceData.LoadAsync(ReferenceDataSet.ReadEmbedded(), ct);

        // Demo accounts have public passwords, so no setting can turn this on outside Development.
        // Runs before the bootstrap because the seeder only fills a database without users.
        if (isDevelopment)
            await seeder.SeedAsync(ct);

        await bootstrapper.EnsureAdminAsync(ct);
    }
}
