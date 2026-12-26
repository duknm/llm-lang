// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm test tên dạng chữ (điền vào ngôn ngữ đã có, không ghi lại, tiếng Anh trống)
// 2026-12-24: ReviewCard.Word có thể null
// 2026-12-24: thêm test MeaningVi (đủ 294 nghĩa, điền, cập nhật, giữ, không ghi lại, thẻ ôn giữ nguyên)
// 2026-12-23: thêm test thứ tự chèn theo khóa và thử lại khi trùng khóa, deadlock
// 2026-12-23: tạo file

using System.Text.Json;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.ReferenceData;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;

namespace Llm.Application.Tests.Infrastructure;

public class ReferenceDataLoaderTests
{
    private const string Hsk1 = "hsk3-2026-1";

    private static async Task LoadAsync(AppDbContext db, ReferenceDataSet data)
    {
        db.ChangeTracker.Clear();
        await new ReferenceDataLoader(db, NullLogger<ReferenceDataLoader>.Instance).LoadAsync(data, CancellationToken.None);
        db.ChangeTracker.Clear();
    }

    /// <summary>Loads the data and returns how many rows were written.</summary>
    private static async Task<int> LoadAndCountChangesAsync(AppDbContext db, ReferenceDataSet data)
    {
        var written = 0;
        void Count(object? sender, SavedChangesEventArgs e) => written += e.EntitiesSavedCount;
        db.SavedChanges += Count;
        await LoadAsync(db, data);
        db.SavedChanges -= Count;
        return written;
    }

    private static ReferenceDataSet Data(params ReferenceDataSet.WordItem[] words) => new(
        [new("zh", "Tiếng Trung", "中文", "ltr", "sans-serif", "zh-CN", true)],
        [new("test", "zh", "Bộ thử", "", 1, words)]);

    private static ReferenceDataSet.WordItem Word(string text, string? textAlt, string? reading, string meaning = "x", string? meaningVi = null) =>
        new(text, textAlt, reading, new WordExtra { MeaningsEn = [meaning] }, meaningVi);

    [Fact]
    public void EmbeddedData_HasTwoLanguagesAndTheWholeHskList_WithoutDuplicates()
    {
        var data = ReferenceDataSet.ReadEmbedded();

        Assert.Equal(["zh", "en"], data.Languages.Select(l => l.Code));
        var list = Assert.Single(data.WordLists);
        Assert.Equal(Hsk1, list.Code);
        Assert.Equal(294, list.Words.Count);
        Assert.Equal(294, list.Words.Select(w => (w.Text, w.Reading, w.TextAlt)).Distinct().Count());
        Assert.DoesNotContain(list.Words, w => w.TextAlt == w.Text);
        Assert.All(list.Words, w =>
        {
            Assert.False(string.IsNullOrWhiteSpace(w.Reading));
            Assert.NotEmpty(w.Extra.MeaningsEn);
            Assert.False(string.IsNullOrWhiteSpace(w.MeaningVi), $"{w.Text} has no Vietnamese meaning");
            Assert.True(w.MeaningVi.EnumerateRunes().Count() <= 80, $"{w.Text} has a meaning over 80 characters");
        });
    }

    [Fact]
    public async Task Load_Twice_DoesNotDuplicateRows()
    {
        await using var db = TestDb.CreateEmpty();

        await LoadAsync(db, ReferenceDataSet.ReadEmbedded());
        await LoadAsync(db, ReferenceDataSet.ReadEmbedded());

        Assert.Equal(2, await db.Languages.CountAsync());
        Assert.Equal(294, await db.Words.CountAsync());
        Assert.Equal(1, await db.WordLists.CountAsync());
        Assert.Equal(294, await db.WordListEntries.CountAsync());
        Assert.False(await db.Words.AnyAsync(w => w.UpdatedAt != null));
    }

    [Fact]
    public async Task Load_StoresNull_WhenTextAltEqualsText()
    {
        await using var db = TestDb.CreateEmpty();
        var data = Data(Word("你", "你", "nǐ"), Word("爱", "愛", "ài"));

        await LoadAsync(db, data);
        await LoadAsync(db, data);

        Assert.Null((await db.Words.SingleAsync(w => w.Text == "你")).TextAlt);
        Assert.Equal("愛", (await db.Words.SingleAsync(w => w.Text == "爱")).TextAlt);
    }

    [Fact]
    public async Task Load_KeepsHomographsApart()
    {
        await using var db = TestDb.CreateEmpty();

        await LoadAsync(db, Data(Word("还", "還", "hái"), Word("还", "還", "huán"), Word("面", null, "miàn"), Word("面", "麵", "miàn")));

        Assert.Equal(4, await db.Words.CountAsync());
    }

    [Fact]
    public async Task Load_GivesIdsInKeyOrder_WhateverTheOrderInTheFile()
    {
        var words = new[] { Word("b", null, "2"), Word("a", null, "2"), Word("b", "x", "1"), Word("b", null, "1") };
        string[] expected = ["a2", "b1", "b1x", "b2"];

        foreach (var data in new[] { Data(words), Data([.. words.Reverse()]) })
        {
            await using var db = TestDb.CreateEmpty();
            await LoadAsync(db, data);

            // Sorted in memory: this is the order EF sorts the inserts by.
            var ids = (await db.Words.ToListAsync()).OrderBy(w => w.Id).Select(w => w.Text + w.Reading + w.TextAlt);
            var entries = await db.WordListEntries.Include(e => e.Word).ToListAsync();
            Assert.Equal(expected, ids);
            Assert.Equal(expected, entries.OrderBy(e => e.Id).Select(e => e.Word.Text + e.Word.Reading + e.Word.TextAlt));
            Assert.Equal(
                data.WordLists[0].Words.Select(w => w.Text + w.Reading + w.TextAlt),
                entries.OrderBy(e => e.OrderIndex).Select(e => e.Word.Text + e.Word.Reading + e.Word.TextAlt));
        }
    }

    [Theory]
    [InlineData(PostgresErrorCodes.UniqueViolation, 1)]
    [InlineData(PostgresErrorCodes.DeadlockDetected, 1)]
    [InlineData(PostgresErrorCodes.DeadlockDetected, 2)]
    public async Task Load_TriesAgain_WhenAnotherInstanceLoadsAtTheSameTime(string sqlState, int failures)
    {
        var saves = new FailingSaves(sqlState, failures);
        await using var db = TestDb.CreateEmpty(saves);

        await LoadAsync(db, Data(Word("爱", "愛", "ài")));

        Assert.Equal(failures + 1, saves.Attempts);
        Assert.Equal(1, await db.Words.CountAsync());
        Assert.Equal(1, await db.WordListEntries.CountAsync());
    }

    [Theory]
    [InlineData(PostgresErrorCodes.DeadlockDetected, 3)]
    [InlineData(PostgresErrorCodes.NotNullViolation, 1)]
    public async Task Load_GivesUp_AfterThreeAttemptsOrOnAnyOtherError(string sqlState, int expectedAttempts)
    {
        var saves = new FailingSaves(sqlState, int.MaxValue);
        await using var db = TestDb.CreateEmpty(saves);

        await Assert.ThrowsAnyAsync<Exception>(() => LoadAsync(db, Data(Word("爱", "愛", "ài"))));

        Assert.Equal(expectedAttempts, saves.Attempts);
    }

    /// <summary>Fails the first saves the way EF and Npgsql report them: a deadlock gets one more wrapper.</summary>
    private sealed class FailingSaves(string sqlState, int failures) : SaveChangesInterceptor
    {
        public int Attempts { get; private set; }

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (++Attempts > failures)
                return new(result);

            var error = new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", sqlState));
            throw sqlState == PostgresErrorCodes.DeadlockDetected ? new InvalidOperationException("transient", error) : error;
        }
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task Load_UpdatesExtra_ButKeepsIsActive_AndMeaningViWhenTheSourceHasNone(string? sourceMeaningVi)
    {
        await using var db = TestDb.CreateEmpty();
        await LoadAsync(db, Data(Word("爱", "愛", "ài", "old")));
        (await db.Words.SingleAsync()).MeaningVi = "yêu";
        (await db.Languages.SingleAsync()).IsActive = false;
        await db.SaveChangesAsync();

        await LoadAsync(db, Data(Word("爱", "愛", "ài", "new", sourceMeaningVi)));

        var word = await db.Words.SingleAsync();
        Assert.Equal("yêu", word.MeaningVi);
        Assert.Equal(["new"], word.Extra.MeaningsEn);
        Assert.False((await db.Languages.SingleAsync()).IsActive);
    }

    [Fact]
    public async Task Load_FillsMeaningVi_InADatabaseLoadedBeforeTheMeaningsExisted_ThenWritesNothing()
    {
        await using var db = TestDb.CreateEmpty();
        var data = ReferenceDataSet.ReadEmbedded();
        var withoutMeanings = data with
        {
            WordLists = [.. data.WordLists.Select(l => l with { Words = [.. l.Words.Select(w => w with { MeaningVi = null })] })],
        };
        await LoadAsync(db, withoutMeanings);
        Assert.Equal(294, await db.Words.CountAsync(w => w.MeaningVi == null));

        Assert.Equal(294, await LoadAndCountChangesAsync(db, data));
        Assert.Equal(294, await db.Words.CountAsync());
        Assert.False(await db.Words.AnyAsync(w => w.MeaningVi == null));
        Assert.StartsWith("alo", (await db.Words.SingleAsync(w => w.Text == "喂")).MeaningVi);

        Assert.Equal(0, await LoadAndCountChangesAsync(db, data));
    }

    [Fact]
    public async Task Load_FillsTheNamesOfTheWrittenForms_InALanguageLoadedBeforeTheyExisted_ThenWritesNothing()
    {
        await using var db = TestDb.CreateEmpty();
        var data = ReferenceDataSet.ReadEmbedded();
        await LoadAsync(db, data with
        {
            Languages = [.. data.Languages.Select(l => l with
            {
                TextName = null, TextAltName = null, TextAltLang = null, TextAltFontFamily = null,
            })],
        });
        Assert.Equal(2, await db.Languages.CountAsync(l => l.TextName == null && l.TextAltName == null));

        Assert.Equal(1, await LoadAndCountChangesAsync(db, data));

        var chinese = await db.Languages.SingleAsync(l => l.Code == "zh");
        Assert.Equal(("Giản thể", "Phồn thể", "zh-Hant"), (chinese.TextName, chinese.TextAltName, chinese.TextAltLang));
        Assert.Contains("Noto Sans TC", chinese.TextAltFontFamily);
        var english = await db.Languages.SingleAsync(l => l.Code == "en");
        Assert.Equal((null, null, null, null),
            (english.TextName, english.TextAltName, english.TextAltLang, english.TextAltFontFamily));

        Assert.Equal(0, await LoadAndCountChangesAsync(db, data));
    }

    [Fact]
    public async Task Load_OverwritesMeaningVi_WhenTheSourceChanges()
    {
        await using var db = TestDb.CreateEmpty();
        await LoadAsync(db, Data(Word("爱", "愛", "ài", meaningVi: "yêu"), Word("书", "書", "shū", meaningVi: "sách")));

        var changes = await LoadAndCountChangesAsync(
            db, Data(Word("爱", "愛", "ài", meaningVi: "yêu; rất thích"), Word("书", "書", "shū", meaningVi: "sách")));

        Assert.Equal(1, changes);
        Assert.Equal("yêu; rất thích", (await db.Words.SingleAsync(w => w.Text == "爱")).MeaningVi);
    }

    [Theory]
    [InlineData("từ a", "từ b", "từ a")]
    [InlineData(null, "từ b", "từ b")]
    [InlineData("từ a", null, "từ a")]
    public async Task Load_TakesTheFirstMeaningViByListCode_WhenListsShareAWord(string? inA, string? inB, string expected)
    {
        ReferenceDataSet.WordListItem List(string code, string? meaningVi) =>
            new(code, "zh", code, "", 1, [Word("爱", "愛", "ài", meaningVi: meaningVi)]);
        var data = Data() with { WordLists = [List("b", inB), List("a", inA)] };
        await using var db = TestDb.CreateEmpty();

        await LoadAsync(db, data);
        Assert.Equal(expected, (await db.Words.SingleAsync()).MeaningVi);

        Assert.Equal(0, await LoadAndCountChangesAsync(db, data));
        Assert.Equal(0, await LoadAndCountChangesAsync(db, data with { WordLists = [.. data.WordLists.Reverse()] }));
    }

    [Fact]
    public async Task Load_LeavesReviewCardsAndLogsAlone_WhenItFillsMeaningVi()
    {
        await using var db = TestDb.CreateEmpty();
        await LoadAsync(db, Data(Word("爱", "愛", "ài")));
        var user = new User { Email = "learner@example.com", DisplayName = "Learner", PasswordHash = "x" };
        var card = new ReviewCard
        {
            UserId = user.Id,
            WordId = (await db.Words.SingleAsync()).Id,
            State = ReviewState.Review,
            DueAt = new DateTime(2027, 1, 5, 0, 0, 0, DateTimeKind.Utc),
            LastReviewAt = new DateTime(2026, 12, 24, 0, 0, 0, DateTimeKind.Utc),
            Stability = 8.2956,
            Difficulty = 1,
            ScheduledDays = 12,
            Reps = 3,
            Lapses = 1,
        };
        db.Users.Add(user);
        db.ReviewCards.Add(card);
        db.ReviewLogs.Add(new ReviewLog { ReviewCardId = card.Id, Rating = ReviewRating.Good, StateAfter = ReviewState.Review });
        await db.SaveChangesAsync();
        async Task<string> ReviewsAsync() => JsonSerializer.Serialize(new
        {
            Cards = await db.ReviewCards.AsNoTracking().ToListAsync(),
            Logs = await db.ReviewLogs.AsNoTracking().ToListAsync(),
        });
        var before = await ReviewsAsync();

        Assert.Equal(1, await LoadAndCountChangesAsync(db, Data(Word("爱", "愛", "ài", meaningVi: "yêu"))));

        Assert.Equal(before, await ReviewsAsync());
        Assert.Equal("yêu", (await db.ReviewCards.Include(c => c.Word).SingleAsync()).Word!.MeaningVi);
    }
}
