// LỊCH SỬ THAY ĐỔI
// 2026-12-28: bỏ qua transaction của EF InMemory
// 2026-12-26: AddLanguageAsync có tên hai dạng chữ
// 2026-12-23: thêm SeededOptionsAsync (chuyển từ QuizManageServiceTests)
// 2026-12-23: thêm AddLanguageAsync
// 2026-12-23: CreateEmpty nhận interceptor để giả lỗi khi lưu
// 2026-12-23: thêm CreateEmpty
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: thay AddAcceptedSubmissionAsync bằng AddProgressAsync (tiến độ không còn dựa vào bài nộp AC)

using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;

namespace Llm.Application.Tests.TestSupport;

public static class TestDb
{
    /// <summary>The in-memory database has no transactions, and by default fails when one is started.</summary>
    public static void IgnoreTransactions(WarningsConfigurationBuilder warnings) =>
        warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning);

    /// <summary>A fresh in-memory database without any rows.</summary>
    public static AppDbContext CreateEmpty(params IInterceptor[] interceptors) => new(
        new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(IgnoreTransactions)
            .AddInterceptors(interceptors)
            .Options,
        TimeProvider.System);

    /// <summary>A fresh in-memory database filled with the demo seed data.</summary>
    public static async Task<AppDbContext> CreateSeededAsync()
    {
        var db = CreateEmpty();
        await new DbSeeder(db, new PasswordHasher<User>(), NullLogger<DbSeeder>.Instance).SeedAsync(CancellationToken.None);
        db.ChangeTracker.Clear();
        return db;
    }

    /// <summary>Lets several contexts share one seeded in-memory database.</summary>
    public static async Task<DbContextOptionsBuilder<AppDbContext>> SeededOptionsAsync()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString());
        await using var db = new AppDbContext(options.Options, TimeProvider.System);
        await new DbSeeder(db, new PasswordHasher<User>(), NullLogger<DbSeeder>.Instance).SeedAsync(CancellationToken.None);
        return options;
    }

    /// <summary>Marks a lesson as completed for a user (one LessonProgress row).</summary>
    public static async Task AddProgressAsync(AppDbContext db, Guid userId, Guid lessonId)
    {
        db.LessonProgress.Add(new LessonProgress { UserId = userId, LessonId = lessonId });
        await db.SaveChangesAsync();
    }

    /// <summary>The demo seed has no languages: they are reference data.</summary>
    public static async Task<Language> AddLanguageAsync(AppDbContext db)
    {
        var language = new Language
        {
            Code = "zh", Name = "Tiếng Trung", NativeName = "中文", FontFamily = "Noto", TtsLocale = "zh-CN",
            TextName = "Giản thể", TextAltName = "Phồn thể", TextAltLang = "zh-Hant", TextAltFontFamily = "Noto TC",
        };
        db.Languages.Add(language);
        await db.SaveChangesAsync();
        return language;
    }
}
