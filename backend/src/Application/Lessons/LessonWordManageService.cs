// LỊCH SỬ THAY ĐỔI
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
                    .Select(w => new LessonWordResponse(w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example))
                    .ToList()))
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
    }

    /// <summary>Replaces the list. Nothing refers to the rows, so all of them are deleted and inserted again.</summary>
    public async Task<ManageLessonWordsResponse> SaveAsync(Guid lessonId, UpsertLessonWordsRequest request, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        var stored = await db.LessonWordSets.SingleOrDefaultAsync(s => s.LessonId == lessonId, ct);
        if ((stored?.Version ?? 0) != request.Version)
            throw await db.ConflictUnlessDeletedAsync(lessonId, ErrorMessages.LessonWordsEditConflict, ct);

        var set = stored ?? new LessonWordSet { LessonId = lessonId };
        if (stored is null)
            db.LessonWordSets.Add(set);
        set.Version++;

        db.LessonWords.RemoveRange(await db.LessonWords.Where(w => w.LessonId == lessonId).ToListAsync(ct));
        var words = request.Words.Select((input, index) => ToWord(lessonId, input, index + 1)).ToList();
        db.LessonWords.AddRange(words);

        try
        {
            await db.SaveLessonPartAsync(lessonId, ErrorMessages.LessonWordsEditConflict, ct);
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
            words.Select(w => new LessonWordResponse(w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example)).ToList());
    }

    private static LessonWord ToWord(Guid lessonId, UpsertLessonWordRequest input, int orderIndex)
    {
        var text = QuizGrading.Clean(input.Text);
        var textAlt = QuizGrading.CleanOptional(input.TextAlt);
        return new LessonWord
        {
            LessonId = lessonId,
            OrderIndex = orderIndex,
            Text = text,
            TextAlt = textAlt == text ? null : textAlt,
            Reading = QuizGrading.CleanOptional(input.Reading),
            MeaningVi = QuizGrading.Clean(input.MeaningVi),
            Example = QuizGrading.CleanOptional(input.Example),
        };
    }
}
