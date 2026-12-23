// LỊCH SỬ THAY ĐỔI
// 2026-12-23: kiểm tra Version khi lưu; sửa hoặc xóa đụng nhau trả 409
// 2026-12-23: tạo file

using System.Data.Common;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Quizzes.Dtos;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>Quiz editing for the course owner and Admin.</summary>
public class QuizManageService(IAppDbContext db, ICurrentUser user)
{
    public async Task<ManageQuizResponse> GetAsync(Guid lessonId, CancellationToken ct)
    {
        await EnsureCanEditLessonAsync(lessonId, ct);
        return ToResponse(await db.Quizzes.AsNoTracking().Include(q => q.Questions)
            .SingleOrDefaultAsync(q => q.LessonId == lessonId, ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound));
    }

    /// <summary>Questions keep their row when they have an id, so earlier attempts stay linked to them.</summary>
    public async Task<ManageQuizResponse> SaveAsync(Guid lessonId, UpsertQuizRequest request, CancellationToken ct)
    {
        await EnsureCanEditLessonAsync(lessonId, ct);
        var stored = await FindQuizAsync(lessonId, ct);
        // Also true when the quiz to create already exists, or the quiz to edit is gone.
        if (stored?.Version != request.Version)
            throw new ConflictException(ErrorMessages.QuizEditConflict);

        var quiz = stored ?? new Quiz { LessonId = lessonId };
        var existing = quiz.Questions.ToDictionary(q => q.Id);
        if (request.Questions.Any(q => q.Id is { } id && !existing.ContainsKey(id)))
            throw new BadRequestException(ErrorMessages.QuizQuestionUnknown);

        if (stored is null)
            db.Quizzes.Add(quiz);
        quiz.PassPercent = request.PassPercent;
        quiz.Version++;

        for (var i = 0; i < request.Questions.Count; i++)
        {
            var input = request.Questions[i];
            QuizQuestion question;
            if (input.Id is { } id)
            {
                existing.Remove(id, out question!);
            }
            else
            {
                // Added through the DbSet: ids are set in code, so EF would take a row found in quiz.Questions for an old one.
                question = new QuizQuestion { QuizId = quiz.Id };
                db.QuizQuestions.Add(question);
            }

            question.OrderIndex = i + 1;
            question.Type = input.Type!.Value;
            question.Prompt = QuizGrading.Clean(input.Prompt);
            question.AudioText = CleanOptional(input.AudioText);
            question.Options = CleanAll(input.Options);
            question.Answers = CleanAll(input.Answers);
            question.Explanation = CleanOptional(input.Explanation);
        }
        db.QuizQuestions.RemoveRange(existing.Values);

        try
        {
            await SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another tab created the quiz first: unique (lesson_id).
            var currentId = await db.Quizzes.Where(q => q.LessonId == lessonId).Select(q => (Guid?)q.Id).FirstOrDefaultAsync(ct);
            if (currentId != stored?.Id)
                throw new ConflictException(ErrorMessages.QuizEditConflict);
            throw;
        }

        // Not read again: a later save by someone else would come back with their version.
        return ToResponse(quiz);
    }

    /// <summary>Also deletes the attempts. Lessons already completed stay completed.</summary>
    public async Task DeleteAsync(Guid lessonId, CancellationToken ct)
    {
        await EnsureCanEditLessonAsync(lessonId, ct);
        db.Quizzes.Remove(await FindQuizAsync(lessonId, ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound));
        await SaveChangesAsync(ct);
    }

    /// <summary>Turns a change made by someone else since the quiz was read into a 409.</summary>
    private async Task SaveChangesAsync(CancellationToken ct)
    {
        try
        {
            try
            {
                await db.SaveChangesAsync(ct);
            }
            // PostgreSQL deadlock_detected: EF writes the questions before the quiz row, so two editors can block each
            // other. This save was rolled back and the other one goes on; trying again then sees the new version.
            // The base exception, because Npgsql wraps a deadlock once more than other errors.
            catch (Exception error) when (error.GetBaseException() is DbException { SqlState: "40P01" })
            {
                await db.SaveChangesAsync(ct);
            }
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(ErrorMessages.QuizEditConflict);
        }
    }

    private static ManageQuizResponse ToResponse(Quiz quiz) => new(
        quiz.Version,
        quiz.PassPercent,
        quiz.Questions.OrderBy(q => q.OrderIndex)
            .Select(q => new ManageQuizQuestionResponse(
                q.Id, q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation))
            .ToList());

    private Task<Quiz?> FindQuizAsync(Guid lessonId, CancellationToken ct) =>
        db.Quizzes.Include(q => q.Questions).SingleOrDefaultAsync(q => q.LessonId == lessonId, ct);

    private async Task EnsureCanEditLessonAsync(Guid lessonId, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Lessons.Where(l => l.Id == lessonId).Select(l => (Guid?)l.Chapter.Course.OwnerId)
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
        user.EnsureCanEdit(ownerId);
    }

    private static List<string> CleanAll(IReadOnlyList<string>? values) => values?.Select(QuizGrading.Clean).ToList() ?? [];

    private static string? CleanOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : QuizGrading.Clean(value);
}
