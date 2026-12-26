// LỊCH SỬ THAY ĐỔI
// 2026-12-26: ghi tên dạng chữ, mã và font của dạng thứ hai
// 2026-12-24: ghi MeaningVi khi nguồn có nghĩa, nguồn trống thì giữ giá trị trong DB
// 2026-12-23: chèn theo thứ tự khóa cố định và thử lại khi trùng khóa hoặc deadlock (nhiều instance cùng khởi động)
// 2026-12-23: tạo file

using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Llm.Infrastructure.Persistence.ReferenceData;

/// <summary>
/// Brings the database in line with the reference data. Safe to run at every startup: adds what is missing,
/// updates names, Extra and MeaningVi, and never deletes. A word without MeaningVi in the source keeps the one in the
/// database, and Language.IsActive is left to whoever edits it.
/// </summary>
/// <remarks>
/// EF inserts in Id order, so new rows get growing ids in the order of their unique key. Instances starting together
/// then insert the same rows in the same order: the later one waits for the first instead of deadlocking with it.
/// </remarks>
public class ReferenceDataLoader(AppDbContext db, ILogger<ReferenceDataLoader> logger)
{
    private const int MaxAttempts = 3;

    private readonly DateTimeOffset _firstId = DateTimeOffset.UtcNow;
    private int _idCount;

    public async Task LoadAsync(ReferenceDataSet data, CancellationToken ct)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await ApplyAsync(data, ct);
                return;
            }
            catch (Exception ex) when (attempt < MaxAttempts && IsConcurrentLoad(ex))
            {
                // Another instance is loading the same rows; the next attempt finds what it has committed.
                logger.LogInformation("Reference data is being loaded by another instance, trying again.");
                db.ChangeTracker.Clear();
            }
        }
    }

    // Npgsql's execution strategy wraps a deadlock in InvalidOperationException, not only in DbUpdateException.
    private static bool IsConcurrentLoad(Exception ex) =>
        ex.GetBaseException() is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation or PostgresErrorCodes.DeadlockDetected
        };

    private Guid NextId() => Guid.CreateVersion7(_firstId.AddMilliseconds(_idCount++));

    private async Task ApplyAsync(ReferenceDataSet data, CancellationToken ct)
    {
        var languages = await db.Languages.ToDictionaryAsync(l => l.Code, ct);
        foreach (var item in data.Languages.OrderBy(l => l.Code, StringComparer.Ordinal))
        {
            if (!languages.TryGetValue(item.Code, out var language))
            {
                language = new Language { Id = NextId(), Code = item.Code, IsActive = item.IsActive };
                languages.Add(item.Code, language);
                db.Languages.Add(language);
            }

            language.Name = item.Name;
            language.NativeName = item.NativeName;
            language.Direction = item.Direction;
            language.FontFamily = item.FontFamily;
            language.TtsLocale = item.TtsLocale;
            language.TextName = item.TextName;
            language.TextAltName = item.TextAltName;
            language.TextAltLang = item.TextAltLang;
            language.TextAltFontFamily = item.TextAltFontFamily;
        }

        foreach (var lists in data.WordLists.GroupBy(l => l.LanguageCode).OrderBy(g => g.Key, StringComparer.Ordinal))
            await ApplyWordListsAsync(languages[lists.Key], [.. lists.OrderBy(l => l.Code, StringComparer.Ordinal)], ct);

        var changes = await db.SaveChangesAsync(ct);
        if (changes > 0)
            logger.LogInformation("Reference data loaded: {Changes} rows added or updated.", changes);
    }

    private async Task ApplyWordListsAsync(
        Language language, List<ReferenceDataSet.WordListItem> items, CancellationToken ct)
    {
        var words = await db.Words.Where(w => w.LanguageId == language.Id)
            .ToDictionaryAsync(w => (w.Text, w.Reading, w.TextAlt), ct);
        var sources = items.SelectMany(l => l.Words).GroupBy(KeyOf)
            .OrderBy(g => g.Key.Text, StringComparer.Ordinal)
            .ThenBy(g => g.Key.Reading, StringComparer.Ordinal)
            .ThenBy(g => g.Key.TextAlt, StringComparer.Ordinal);
        foreach (var source in sources)
        {
            if (!words.TryGetValue(source.Key, out var word))
            {
                var (text, reading, textAlt) = source.Key;
                word = new Word { Id = NextId(), LanguageId = language.Id, Text = text, Reading = reading, TextAlt = textAlt };
                words.Add(source.Key, word);
                db.Words.Add(word);
            }

            // When lists share a word, the first list decides its Extra; otherwise they would overwrite each other forever.
            word.Extra = source.First().Extra;

            // Same rule for MeaningVi, except that lists without one are passed over.
            if (source.FirstOrDefault(w => !string.IsNullOrWhiteSpace(w.MeaningVi)) is { MeaningVi: var meaningVi })
                word.MeaningVi = meaningVi;
        }

        foreach (var item in items)
        {
            var list = await db.WordLists.Include(l => l.Entries).FirstOrDefaultAsync(l => l.Code == item.Code, ct);
            if (list is null)
            {
                list = new WordList { Id = NextId(), Code = item.Code, LanguageId = language.Id };
                db.WordLists.Add(list);
            }

            list.Name = item.Name;
            list.Description = item.Description;
            list.OrderIndex = item.OrderIndex;

            var entries = list.Entries.ToDictionary(e => e.WordId);
            var positions = item.Words.Select((source, index) => (WordId: words[KeyOf(source)].Id, OrderIndex: index + 1));
            foreach (var (wordId, orderIndex) in positions.OrderBy(p => p.WordId))
            {
                if (!entries.TryGetValue(wordId, out var entry))
                {
                    entry = new WordListEntry { Id = NextId(), WordListId = list.Id, WordId = wordId };
                    entries.Add(wordId, entry);
                    db.WordListEntries.Add(entry);
                }

                entry.OrderIndex = orderIndex;
            }
        }
    }

    /// <summary>The unique key of a word. TextAlt is only kept when it differs from Text.</summary>
    private static (string Text, string? Reading, string? TextAlt) KeyOf(ReferenceDataSet.WordItem word) =>
        (word.Text, word.Reading, word.TextAlt == word.Text ? null : word.TextAlt);
}
