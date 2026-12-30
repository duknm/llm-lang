// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mã lượt làm chống nộp trùng; phần đọc đề và chấm dùng chung với bài tập về nhà
// 2026-12-28: đề trả thêm bài đọc và giới hạn thời gian
// 2026-12-26: dùng LanguageResponse.From
// 2026-12-23: chụp lại WordText khi nộp bài
// 2026-12-23: kết quả chấm trả thêm PassPercent
// 2026-12-23: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Assignments;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>
/// Taking a quiz. Whoever may open the lesson may take its quiz, as often as they like. AssignmentService checks who may
/// take the quiz of an assignment, then uses the same reading and grading.
/// </summary>
public class QuizService(IAppDbContext db, LessonService lessons, TimeProvider clock)
{
    private const int MaxSaveTries = 20;

    public async Task<QuizResponse> GetAsync(Guid lessonId, CancellationToken ct)
    {
        await lessons.RequireAccessAsync(lessonId, ct);
        return await ReadAsync(QuizOwner.Lesson(lessonId), ct);
    }

    /// <summary>Grades and stores one attempt. Passing also completes the lesson, in the same save.</summary>
    public async Task<QuizAttemptResponse> SubmitAsync(Guid lessonId, SubmitQuizRequest request, CancellationToken ct)
    {
        var access = await lessons.RequireAccessAsync(lessonId, ct);
        return await GradeAsync(
            QuizOwner.Lesson(lessonId), access.UserId, request, clock.GetUtcNow().UtcDateTime, null,
            access.Completed.Contains(lessonId) ? null : new LessonProgress { UserId = access.UserId, LessonId = lessonId }, ct);
    }

    /// <summary>The questions without anything that tells the answers. Access is checked by the caller.</summary>
    internal async Task<QuizResponse> ReadAsync(QuizOwner owner, CancellationToken ct)
    {
        // Passages are read through the questions: a second list in this query would multiply the rows, and a second
        // query could see a newer version of the quiz.
        var quiz = await db.Quizzes.AsNoTracking()
            .Where(owner.HasQuiz)
            .Select(q => new
            {
                q.PassPercent,
                q.TimeLimitMinutes,
                Language = q.Lesson!.Chapter.Course.Language != null ? LanguageResponse.From(q.Lesson.Chapter.Course.Language)
                    : q.Assignment!.Course.Language != null ? LanguageResponse.From(q.Assignment.Course.Language)
                    : null,
                Questions = q.Questions.OrderBy(x => x.OrderIndex)
                    .Select(x => new
                    {
                        Shown = new QuizQuestionResponse(x.Id, x.Type, x.Prompt, x.AudioText, x.Options, x.PassageId),
                        Passage = x.Passage == null
                            ? null
                            : new QuizPassageResponse(x.Passage.Id, x.Passage.Title, x.Passage.Content, x.Passage.Source),
                    })
                    .ToList(),
            })
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException(owner.QuizNotFoundMessage);
        return new QuizResponse(
            quiz.PassPercent,
            quiz.TimeLimitMinutes,
            quiz.Language,
            quiz.Questions.Select(q => q.Passage).OfType<QuizPassageResponse>().DistinctBy(p => p.Id).ToList(),
            quiz.Questions.Select(q => q.Shown).ToList());
    }

    /// <summary>
    /// Grades and stores one attempt, or gives back the one that has this ClientId already. Access is checked by the caller.
    /// </summary>
    /// <param name="now">When the request came. The limits of homework are always checked for this moment, also when saving takes longer.</param>
    /// <param name="terms">Those of the learner for an assignment; null for a lesson, which has no limits.</param>
    /// <param name="progress">Stored too when the attempt passes.</param>
    internal async Task<QuizAttemptResponse> GradeAsync(
        QuizOwner owner, Guid userId, SubmitQuizRequest request, DateTime now, AssignmentTerms? terms, LessonProgress? progress,
        CancellationToken ct)
    {
        // Before every other check: the first try may have used the last attempt, or come just before the due time.
        if (await FindRepeatAsync(owner, userId, request.ClientId, now, terms, ct) is { } repeat)
            return repeat;

        var quiz = await db.Quizzes.AsNoTracking()
            .Include(q => q.Questions.OrderBy(x => x.OrderIndex))
            .FirstOrDefaultAsync(owner.HasQuiz, ct) ?? throw new NotFoundException(owner.QuizNotFoundMessage);
        var number = await NextNumberAsync(quiz.Id, userId, now, terms, ct);

        var given = request.Answers.ToDictionary(a => a.QuestionId, a => a.Answer ?? string.Empty);
        if (given.Count != quiz.Questions.Count || !quiz.Questions.All(q => IsAnswerable(q, given)))
            throw new ConflictException(ErrorMessages.QuizChanged, ErrorCodes.QuizChanged);

        var attempt = new QuizAttempt
        {
            UserId = userId,
            QuizId = quiz.Id,
            ClientId = request.ClientId,
            Number = number,
            // The moment that was checked: a slow save must not turn an attempt in time into a late one.
            CreatedAt = now,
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
        var results = quiz.Questions.Zip(attempt.Answers, ToResult).ToList();

        db.QuizAttempts.Add(attempt);
        if (!attempt.Passed)
            progress = null;
        if (progress is not null)
            db.LessonProgress.Add(progress);
        return await SaveAsync(owner, quiz, attempt, progress, now, terms, ct)
            ?? ToResponse(attempt, quiz.PassPercent, results, false, now, terms);
    }

    /// <summary>
    /// The number of the next submission of homework, or the reason why there is none. Null for the quiz of a lesson.
    /// </summary>
    private async Task<int?> NextNumberAsync(Guid quizId, Guid userId, DateTime now, AssignmentTerms? terms, CancellationToken ct)
    {
        if (terms is null)
            return null;
        var submitted = await db.QuizAttempts.CountAsync(a => a.QuizId == quizId && a.UserId == userId, ct);
        terms.EnsureOpen(now, submitted);
        return submitted + 1;
    }

    /// <summary>Only looks among the attempts of this learner at this quiz: the code of someone else finds nothing.</summary>
    private async Task<QuizAttemptResponse?> FindRepeatAsync(
        QuizOwner owner, Guid userId, Guid? clientId, DateTime now, AssignmentTerms? terms, CancellationToken ct)
    {
        if (clientId is null)
            return null;
        var quizzes = db.Quizzes.Where(owner.HasQuiz);
        var stored = await db.QuizAttempts.AsNoTracking()
            .Where(a => a.UserId == userId && a.ClientId == clientId && quizzes.Any(q => q.Id == a.QuizId))
            .Include(a => a.Quiz).Include(a => a.Answers).ThenInclude(a => a.Question)
            .SingleOrDefaultAsync(ct);
        if (stored is null)
            return null;
        var results = stored.Answers.Where(a => a.Question is not null).OrderBy(a => a.Question!.OrderIndex)
            .Select(a => ToResult(a.Question!, a)).ToList();
        return ToResponse(stored, stored.Quiz.PassPercent, results, true, now, terms);
    }

    private static QuizAnswerResult ToResult(QuizQuestion question, QuizAttemptAnswer answer) =>
        new(question.Id, answer.IsCorrect, question.Answers, question.Explanation, answer.GivenAnswer);

    private static QuizAttemptResponse ToResponse(
        QuizAttempt attempt, int passPercent, IReadOnlyList<QuizAnswerResult> results, bool isRepeat, DateTime now, AssignmentTerms? terms)
    {
        var answersOpenAt = terms?.AnswersOpenAt(now);
        return new QuizAttemptResponse(
            attempt.CorrectCount, attempt.TotalCount, QuizGrading.ScorePercent(attempt.CorrectCount, attempt.TotalCount),
            passPercent, attempt.Passed, answersOpenAt is null ? results : [], attempt.CreatedAt, isRepeat, answersOpenAt);
    }

    /// <summary>False when the question is missing, or its options were edited after the learner loaded them.</summary>
    private static bool IsAnswerable(QuizQuestion question, Dictionary<Guid, string> given) =>
        given.TryGetValue(question.Id, out var answer)
        && (question.Type != QuizQuestionType.SingleChoice
            || string.IsNullOrWhiteSpace(answer)
            || question.Options.Contains(answer));

    /// <summary>Stores the attempt. Not null when a request with the same ClientId was faster: its result.</summary>
    private async Task<QuizAttemptResponse?> SaveAsync(
        QuizOwner owner, Quiz quiz, QuizAttempt attempt, LessonProgress? progress, DateTime now, AssignmentTerms? terms, CancellationToken ct)
    {
        for (var tries = 1; ; tries++)
        {
            try
            {
                await db.SaveChangesAsync(ct);
                return null;
            }
            // The whole save was rolled back, and its rows are still waiting to be added.
            catch (DbUpdateException) when (tries < MaxSaveTries)
            {
                // Unique (user_id, quiz_id, client_id).
                if (await FindRepeatAsync(owner, attempt.UserId, attempt.ClientId, now, terms, ct) is { } repeat)
                    return repeat;

                // A concurrent request completed the lesson first: unique (user_id, lesson_id). Store the attempt without
                // the progress row. Removing an unsaved row only untracks it.
                if (progress is not null
                    && await db.LessonProgress.AnyAsync(p => p.UserId == progress.UserId && p.LessonId == progress.LessonId, ct))
                {
                    db.LessonProgress.Remove(progress);
                    progress = null;
                    continue;
                }

                if (terms is not null)
                {
                    if (!await db.Quizzes.AnyAsync(q => q.Id == quiz.Id, ct))
                        throw new NotFoundException(ErrorMessages.AssignmentNotFound);
                    // Another submission took this number: unique (user_id, quiz_id, number). All limits are checked again,
                    // or two late submissions at the same moment would both count as the first one.
                    var number = await NextNumberAsync(quiz.Id, attempt.UserId, now, terms, ct);
                    if (number != attempt.Number)
                    {
                        attempt.Number = number;
                        continue;
                    }
                }

                // The author deleted the quiz or a question after it was read.
                var questionIds = quiz.Questions.Select(q => q.Id).ToList();
                if (await db.QuizQuestions.CountAsync(q => questionIds.Contains(q.Id), ct) != questionIds.Count)
                    throw new ConflictException(ErrorMessages.QuizChanged, ErrorCodes.QuizChanged);
                throw;
            }
        }
    }
}
