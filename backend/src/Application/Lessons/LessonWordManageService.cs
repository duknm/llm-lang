// LỊCH SỬ THAY ĐỔI
// 2026-12-29: theo LessonEditing mới
// 2026-12-28: tách Apply để nhập chương từ file dùng chung
// 2026-12-24: từ không có phiên âm không còn được ghép chỉ theo chữ
// 2026-12-24: giữ Id của từ giữa các lần lưu, vì thẻ ôn trỏ tới nó
// 2026-12-23: bài học bị xóa trong lúc lưu luôn trả 404
// 2026-12-23: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Lessons;

/// <summary>Editing the words of a lesson, for the course owner and Admin. Never touches the shared Word table.</summary>
public class LessonWordManageService(IAppDbContext db, ICurrentUser user)
{
    public async Task<ManageLessonWordsResponse> GetAsync(Guid lessonId, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        // One query, so the version always belongs to these words.
        return await db.Lessons.AsNoTracking()
            .Where(l => l.Id == lessonId)
            .Select(l => new ManageLessonWordsResponse(
                db.LessonWordSets.Where(s => s.LessonId == l.Id).Select(s => s.Version).FirstOrDefault(),
                l.Words.OrderBy(w => w.OrderIndex)
                    .Select(w => new ManageLessonWordResponse(w.Id, w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example))
                    .ToList()))
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
    }

    /// <summary>
    /// Replaces the list. A word that is still there keeps its row, because learners' review cards refer to it;
    /// deleting a row deletes those cards.
    /// </summary>
    public async Task<ManageLessonWordsResponse> SaveAsync(Guid lessonId, UpsertLessonWordsRequest request, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        var lesson = db.Lessons.Where(l => l.Id == lessonId);
        // Words before the version: when the version still matches, nobody saved in between, so the words match it too.
        var existing = await db.LessonWords.Where(w => w.LessonId == lessonId).OrderBy(w => w.OrderIndex).ToListAsync(ct);
        var stored = await db.LessonWordSets.SingleOrDefaultAsync(s => s.LessonId == lessonId, ct);
        if ((stored?.Version ?? 0) != request.Version)
            throw await LessonEditing.ConflictUnlessDeletedAsync(
                lesson, ErrorMessages.LessonNotFound, ErrorMessages.LessonWordsEditConflict, ct);

        var (set, words) = Apply(db, lessonId, stored, existing, request.Words);

        try
        {
            await db.SavePartAsync(lesson, ErrorMessages.LessonNotFound, ErrorMessages.LessonWordsEditConflict, ct);
        }
        catch (DbUpdateException)
        {
            // Another tab saved the first list: unique (lesson_id).
            if (stored is null && await db.LessonWordSets.AnyAsync(s => s.LessonId == lessonId, ct))
                throw new ConflictException(ErrorMessages.LessonWordsEditConflict);
            throw;
        }

        // Not read again: a later save by someone else would come back with their version.
        return new ManageLessonWordsResponse(
            set.Version,
            words.Select(w => new ManageLessonWordResponse(w.Id, w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example))
                .ToList());
    }

    /// <summary>
    /// Puts the rows into the list and raises its version. Does not save: importing chapters adds many lists at once.
    /// existing are all stored words of the lesson.
    /// </summary>
    internal static (LessonWordSet Set, List<LessonWord> Words) Apply(
        IAppDbContext db, Guid lessonId, LessonWordSet? stored, List<LessonWord> existing, IReadOnlyList<UpsertLessonWordRequest> rows)
    {
        var kept = MatchStored(existing, rows);

        var set = stored ?? new LessonWordSet { LessonId = lessonId };
        if (stored is null)
            db.LessonWordSets.Add(set);
        set.Version++;

        var words = new List<LessonWord>(rows.Count);
        for (var i = 0; i < rows.Count; i++)
        {
            var word = kept[i];
            if (word is null)
            {
                word = new LessonWord { LessonId = lessonId };
                db.LessonWords.Add(word);
            }
            Fill(word, rows[i], i + 1);
            words.Add(word);
        }
        db.LessonWords.RemoveRange(existing.Except(words));
        return (set, words);
    }

    /// <summary>
    /// The stored word that each row continues, or null for a new word. Rows without an id (CSV import, pasted cells,
    /// older clients) are matched by content, from the most to the least exact, and each stored word is used once.
    /// The editor follows the same rules (matchSavedWords in lessonWords.ts) to warn about words that would be deleted.
    /// </summary>
    private static LessonWord?[] MatchStored(IReadOnlyList<LessonWord> stored, IReadOnlyList<UpsertLessonWordRequest> rows)
    {
        var matches = new LessonWord?[rows.Count];
        var unused = stored.ToList();
        for (var i = 0; i < rows.Count; i++)
        {
            if (rows[i].Id is not { } id)
                continue;
            // Also a word of another lesson: only the words of this one are loaded.
            matches[i] = unused.Find(w => w.Id == id) ?? throw new BadRequestException(ErrorMessages.LessonWordUnknown);
            unused.Remove(matches[i]!);
        }

        var storedTexts = stored.ToDictionary(w => w, w => Texts(w.Text, w.Reading, w.MeaningVi));
        var rowTexts = rows.Select(r => Texts(r.Text, r.Reading, r.MeaningVi)).ToList();
        // Text and reading may repeat with another meaning, so all three are compared first.
        MatchBy((a, b) => a == b);
        // Without a reading, only the text would be left to compare: "bank" (money) is not "bank" (seat).
        MatchBy((a, b) => a.Reading != "" && a.Text == b.Text && a.Reading == b.Reading);
        MatchBy((a, b) => a.Text == b.Text && a.Meaning == b.Meaning);
        return matches;

        void MatchBy(Func<WordTexts, WordTexts, bool> isSame)
        {
            for (var i = 0; i < rows.Count; i++)
            {
                if (matches[i] is null && unused.Find(w => isSame(storedTexts[w], rowTexts[i])) is { } word)
                {
                    matches[i] = word;
                    unused.Remove(word);
                }
            }
        }

        static WordTexts Texts(string text, string? reading, string meaning) =>
            new(QuizGrading.CleanLine(text), QuizGrading.CleanLine(reading ?? ""), QuizGrading.CleanLine(meaning));
    }

    private readonly record struct WordTexts(string Text, string Reading, string Meaning);

    private static void Fill(LessonWord word, UpsertLessonWordRequest input, int orderIndex)
    {
        var textAlt = QuizGrading.CleanOptional(input.TextAlt);
        word.OrderIndex = orderIndex;
        word.Text = QuizGrading.Clean(input.Text);
        word.TextAlt = textAlt == word.Text ? null : textAlt;
        word.Reading = QuizGrading.CleanOptional(input.Reading);
        word.MeaningVi = QuizGrading.Clean(input.MeaningVi);
        word.Example = QuizGrading.CleanOptional(input.Example);
    }
}
