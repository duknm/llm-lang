// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm test thứ tự chèn theo khóa và thử lại khi trùng khóa, deadlock
// 2026-12-23: tạo file

using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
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

    private static ReferenceDataSet Data(params ReferenceDataSet.WordItem[] words) => new(
        [new("zh", "Tiếng Trung", "中文", "ltr", "sans-serif", "zh-CN", true)],
        [new("test", "zh", "Bộ thử", "", 1, words)]);

    private static ReferenceDataSet.WordItem Word(string text, string? textAlt, string? reading, string meaning = "x") =>
        new(text, textAlt, reading, new WordExtra { MeaningsEn = [meaning] });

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

    [Fact]
    public async Task Load_UpdatesExtra_ButKeepsMeaningViAndIsActive()
    {
        await using var db = TestDb.CreateEmpty();
        await LoadAsync(db, Data(Word("爱", "愛", "ài", "old")));
        (await db.Words.SingleAsync()).MeaningVi = "yêu";
        (await db.Languages.SingleAsync()).IsActive = false;
        await db.SaveChangesAsync();

        await LoadAsync(db, Data(Word("爱", "愛", "ài", "new")));

        var word = await db.Words.SingleAsync();
        Assert.Equal("yêu", word.MeaningVi);
        Assert.Equal(["new"], word.Extra.MeaningsEn);
        Assert.False((await db.Languages.SingleAsync()).IsActive);
    }
}
