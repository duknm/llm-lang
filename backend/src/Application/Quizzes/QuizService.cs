// LỊCH SỬ THAY ĐỔI
// 2026-12-23: chụp lại WordText khi nộp bài
// 2026-12-23: kết quả chấm trả thêm PassPercent
// 2026-12-23: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>Taking a quiz. Whoever may open the lesson may take its quiz, as often as they like.</summary>
public class QuizService(IAppDbContext db, LessonService lessons)
{
    public async Task<QuizResponse> GetAsync(Guid lessonId, CancellationToken ct)
    {
        await lessons.RequireAccessAsync(lessonId, ct);
        return await db.Quizzes.AsNoTracking()
            .Where(q => q.LessonId == lessonId)
            .Select(q => new QuizResponse(
                q.PassPercent,
                q.Lesson.Chapter.Course.Language == null ? null : new LanguageResponse(
                    q.Lesson.Chapter.Course.Language.Code,
                    q.Lesson.Chapter.Course.Language.Name,
                    q.Lesson.Chapter.Course.Language.NativeName,
                    q.Lesson.Chapter.Course.Language.Direction,
                    q.Lesson.Chapter.Course.Language.FontFamily,
                    q.Lesson.Chapter.Course.Language.TtsLocale),
                q.Questions.OrderBy(x => x.OrderIndex)
                    .Select(x => new QuizQuestionResponse(x.Id, x.Type, x.Prompt, x.AudioText, x.Options))
                    .ToList()))
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound);
    }

    /// <summary>Grades and stores one attempt. Passing also completes the lesson, in the same save.</summary>
    public async Task<QuizAttemptResponse> SubmitAsync(Guid lessonId, SubmitQuizRequest request, CancellationToken ct)
    {
        var access = await lessons.RequireAccessAsync(lessonId, ct);
        var quiz = await db.Quizzes.AsNoTracking()
            .Include(q => q.Questions.OrderBy(x => x.OrderIndex))
            .FirstOrDefaultAsync(q => q.LessonId == lessonId, ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound);

        var given = request.Answers.ToDictionary(a => a.QuestionId, a => a.Answer ?? string.Empty);
        if (given.Count != quiz.Questions.Count || !quiz.Questions.All(q => IsAnswerable(q, given)))
            throw new ConflictException(ErrorMessages.QuizChanged);

        var attempt = new QuizAttempt
        {
            UserId = access.UserId,
            QuizId = quiz.Id,
            TotalCount = quiz.Questions.Count,
            Answers = quiz.Questions.Select(q => new QuizAttemptAnswer
            {
                QuestionId = q.Id,
                Prompt = q.Prompt,
                WordText = q.WordText,
                GivenAnswer = given[q.Id],
                IsCorrect = QuizGrading.IsCorrect(q, given[q.Id]),
            }).ToList(),
        };
        attempt.CorrectCount = attempt.Answers.Count(a => a.IsCorrect);
        attempt.Passed = QuizGrading.IsPassed(attempt.CorrectCount, attempt.TotalCount, quiz.PassPercent);
        var results = quiz.Questions
            .Zip(attempt.Answers, (q, a) => new QuizAnswerResult(q.Id, a.IsCorrect, q.Answers, q.Explanation))
            .ToList();

        db.QuizAttempts.Add(attempt);
        LessonProgress? progress = null;
        if (attempt.Passed && !access.Completed.Contains(lessonId))
        {
            progress = new LessonProgress { UserId = access.UserId, LessonId = lessonId };
            db.LessonProgress.Add(progress);
        }
        await SaveAsync(quiz, progress, ct);

        return new QuizAttemptResponse(
            attempt.CorrectCount, attempt.TotalCount,
            QuizGrading.ScorePercent(attempt.CorrectCount, attempt.TotalCount), quiz.PassPercent, attempt.Passed, results);
    }

    /// <summary>False when the question is missing, or its options were edited after the learner loaded them.</summary>
    private static bool IsAnswerable(QuizQuestion question, Dictionary<Guid, string> given) =>
        given.TryGetValue(question.Id, out var answer)
        && (question.Type != QuizQuestionType.SingleChoice
            || string.IsNullOrWhiteSpace(answer)
            || question.Options.Contains(answer));

    private async Task SaveAsync(Quiz quiz, LessonProgress? progress, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // A concurrent request completed the lesson first: unique (user_id, lesson_id). The whole save was rolled
            // back, so store the attempt again without the progress row. Removing an unsaved row only untracks it.
            if (progress is not null
                && await db.LessonProgress.AnyAsync(p => p.UserId == progress.UserId && p.LessonId == progress.LessonId, ct))
            {
                db.LessonProgress.Remove(progress);
                await SaveAsync(quiz, null, ct);
                return;
            }

            // The author deleted the quiz or a question after it was read.
            var questionIds = quiz.Questions.Select(q => q.Id).ToList();
            if (await db.QuizQuestions.CountAsync(q => questionIds.Contains(q.Id), ct) != questionIds.Count)
                throw new ConflictException(ErrorMessages.QuizChanged);
            throw;
        }
    }
}
