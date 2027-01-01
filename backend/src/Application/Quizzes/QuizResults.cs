// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm GetWrongSharesAsync, tỉ lệ sai từng câu của nhiều quiz
// 2026-12-30: câu trả lời là số thì gom theo giá trị
// 2026-12-29: tạo file (chuyển từ CourseProgressService), dùng chung cho quiz trong chương và bài tập về nhà

using System.Linq.Expressions;
using System.Numerics;
using Llm.Application.Abstractions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Quizzes.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>
/// Reads the results of any quiz, of a lesson or an assignment, so that both have the same numbers. Who may see them, and
/// whose attempts count, is up to the caller.
/// </summary>
internal static class QuizResults
{
    public static readonly Expression<Func<QuizAttempt, LearnerAttemptItem>> ToAttemptItem = a => new LearnerAttemptItem(
        a.Id, a.Quiz.LessonId, a.Quiz.Lesson != null ? a.Quiz.Lesson.Title : a.Quiz.Assignment!.Title,
        a.CreatedAt, a.CorrectCount, a.TotalCount,
        // Integer division: rounded down, like QuizGrading.ScorePercent.
        a.CorrectCount * 100 / a.TotalCount, a.Passed, false);

    /// <summary>The attempts at one quiz that had the same number of questions: it changes when the quiz is edited.</summary>
    public record ScoreRow(
        Guid QuizId, int TotalCount, int Attempts, int CorrectSum, int LowestCorrect, int HighestCorrect, int Passed, DateTime LastAt);

    /// <summary>The learners who gave the same answer to one question, with the same grade.</summary>
    private record GivenRow(Guid QuestionId, string Text, bool IsCorrect, int Learners, DateTime FirstAt);

    /// <summary>
    /// Keeps each learner's latest attempt at each quiz. Attempts at the same moment are decided by id, always by the
    /// database: the same order as ORDER BY created_at DESC, id DESC.
    /// </summary>
    public static IQueryable<QuizAttempt> LatestOnly(IAppDbContext db, IQueryable<QuizAttempt> attempts) =>
        attempts.Where(a => !db.QuizAttempts.Any(b =>
            b.UserId == a.UserId && b.QuizId == a.QuizId
            && (b.CreatedAt > a.CreatedAt || (b.CreatedAt == a.CreatedAt && b.Id.CompareTo(a.Id) > 0))));

    /// <summary>Everything the averages need, in a few rows per quiz. Shared, so that every page has the same numbers.</summary>
    public static Task<List<ScoreRow>> GetScoresAsync(IQueryable<QuizAttempt> latest, CancellationToken ct) =>
        latest.GroupBy(a => new { a.QuizId, a.TotalCount })
            .Select(g => new ScoreRow(
                g.Key.QuizId, g.Key.TotalCount, g.Count(), g.Sum(a => a.CorrectCount),
                g.Min(a => a.CorrectCount), g.Max(a => a.CorrectCount), g.Count(a => a.Passed), g.Max(a => a.CreatedAt)))
            .ToListAsync(ct);

    /// <summary>
    /// The mean of everyone's percentage, rounded down once. In whole numbers: as fractions, 1/3 and 2/3 could add up to
    /// a little less than 1, and give 49% instead of 50%.
    /// </summary>
    public static int? AveragePercent(IReadOnlyCollection<ScoreRow> scores)
    {
        if (scores.Count == 0)
            return null;
        BigInteger sum = 0, unit = 1;
        foreach (var score in scores)
        {
            sum = sum * score.TotalCount + unit * score.CorrectSum * 100;
            unit *= score.TotalCount;
        }
        return (int)(sum / (unit * scores.Sum(s => s.Attempts)));
    }

    /// <summary>What was answered in one attempt, with the passages of its questions.</summary>
    public static async Task<(IReadOnlyList<LearnerAnswerItem> Answers, IReadOnlyList<LearnerAttemptPassageResponse> Passages)>
        ReadAnswersAsync(IAppDbContext db, LearnerAttemptItem attempt, CancellationToken ct)
    {
        // The order at that time was not stored: use the current one, with deleted questions last.
        var answers = await db.QuizAttemptAnswers.AsNoTracking()
            .Where(a => a.AttemptId == attempt.Id)
            .OrderBy(a => a.Question == null).ThenBy(a => (int?)a.Question!.OrderIndex).ThenBy(a => a.Id)
            .Include(a => a.Question)
            .ToListAsync(ct);

        var items = answers.Select(a => ToAnswerItem(a, attempt.SubmittedAt)).ToList();

        // In a query of their own: joined to the answers, a long text would come once per question.
        var passageIds = items.Select(i => i.PassageId).OfType<Guid>().Distinct().ToList();
        var passages = await db.QuizPassages.AsNoTracking()
            .Where(p => passageIds.Contains(p.Id))
            .Select(p => new LearnerAttemptPassageResponse(
                p.Id, p.Title, p.Content, p.Source, (p.UpdatedAt ?? p.CreatedAt) >= attempt.SubmittedAt))
            .ToListAsync(ct);
        return (items, passages.OrderBy(p => passageIds.IndexOf(p.Id)).ToList());
    }

    /// <summary>What the latest attempts at one quiz answered to each question, and its passages.</summary>
    public static async Task<(IReadOnlyList<QuestionStatsItem> Questions, IReadOnlyList<QuizPassageResponse> Passages)>
        GetQuestionStatsAsync(IAppDbContext db, Guid quizId, IQueryable<QuizAttempt> latest, CancellationToken ct)
    {
        var questions = await db.QuizQuestions.AsNoTracking()
            .Where(q => q.QuizId == quizId)
            .OrderBy(q => q.OrderIndex).ThenBy(q => q.Id)
            .ToListAsync(ct);
        var passages = await db.QuizPassages.AsNoTracking()
            .Where(p => p.QuizId == quizId)
            .Select(p => new QuizPassageResponse(p.Id, p.Title, p.Content, p.Source))
            .ToDictionaryAsync(p => p.Id, ct);
        // Grouped by the database: a big class gives as many rows as there are different answers.
        var given = await latest
            .SelectMany(a => a.Answers, (a, x) => new
            {
                x.QuestionId, x.GivenAnswer, x.IsCorrect, a.CreatedAt, IsSamePrompt = x.Question != null && x.Question.Prompt == x.Prompt,
            })
            .Where(x => x.IsSamePrompt)
            .GroupBy(x => new { x.QuestionId, x.GivenAnswer, x.IsCorrect })
            .Select(g => new GivenRow(g.Key.QuestionId!.Value, g.Key.GivenAnswer, g.Key.IsCorrect, g.Count(), g.Min(x => x.CreatedAt)))
            .ToListAsync(ct);
        var givenByQuestion = given.ToLookup(g => g.QuestionId);

        return (
            questions.Select(q => ToQuestionStats(q, givenByQuestion[q.Id].ToList())).ToList(),
            // In the order of their questions; one without any is not part of the quiz.
            questions.Select(q => q.PassageId).OfType<Guid>().Distinct().Where(passages.ContainsKey).Select(id => passages[id]).ToList());
    }

    /// <summary>The wrong share of every answered question, from 0 to 1. Counts the same answers as GetQuestionStatsAsync.</summary>
    public static async Task<Dictionary<Guid, double>> GetWrongSharesAsync(IQueryable<QuizAttempt> latest, CancellationToken ct)
    {
        var counts = await latest
            .SelectMany(a => a.Answers)
            .Where(x => x.Question != null && x.Question.Prompt == x.Prompt)
            .GroupBy(x => x.QuestionId)
            .Select(g => new { QuestionId = g.Key!.Value, Wrong = g.Count(x => !x.IsCorrect), Total = g.Count() })
            .ToListAsync(ct);
        return counts.ToDictionary(c => c.QuestionId, c => (double)c.Wrong / c.Total);
    }

    private static QuestionStatsItem ToQuestionStats(QuizQuestion question, IReadOnlyList<GivenRow> given)
    {
        static int Count(IEnumerable<GivenRow> rows) => rows.Sum(r => r.Learners);

        var isChoice = question.Type == QuizQuestionType.SingleChoice;
        var answered = Count(given);
        var wrong = given.Where(g => !g.IsCorrect).ToList();
        var written = given.Where(g => !string.IsNullOrWhiteSpace(g.Text)).ToList();
        var wrongAnswers = isChoice
            ? []
            : written.Where(g => !g.IsCorrect)
                .GroupBy(g => QuizGrading.GroupKey(question.Type, g.Text))
                // Shown as most of them wrote it.
                .Select(g => new AnswerCountItem(
                    g.OrderByDescending(r => r.Learners).ThenBy(r => r.Text, StringComparer.Ordinal).First().Text, Count(g)))
                .OrderByDescending(a => a.Learners).ThenBy(a => a.Text, StringComparer.Ordinal)
                .Take(CourseProgressService.MaxWrongAnswers)
                .ToList();
        return new QuestionStatsItem(
            question.Id, question.Type, question.Prompt, question.Answers, question.Explanation, question.AudioText,
            question.WordText, question.PassageId,
            answered,
            Count(wrong),
            answered - Count(written),
            answered == 0 ? null : Count(wrong) * 100 / answered,
            question.Options.Select(o => new AnswerCountItem(o, Count(written.Where(g => g.Text == o)))).ToList(),
            isChoice ? Count(written.Where(g => !question.Options.Contains(g.Text))) : 0,
            wrongAnswers,
            given.Any(g => IsEdited(question, g.Text, g.IsCorrect, g.FirstAt)));
    }

    private static LearnerAnswerItem ToAnswerItem(QuizAttemptAnswer answer, DateTime submittedAt)
    {
        var state = StateOf(answer, submittedAt);
        // Of another prompt, they would only mislead.
        var question = state is QuestionState.Unchanged or QuestionState.Edited ? answer.Question : null;
        return new LearnerAnswerItem(
            answer.Prompt, answer.WordText, answer.GivenAnswer, answer.IsCorrect, state,
            question?.Answers ?? [], question?.Options ?? [], question?.Explanation, question?.AudioText, question?.PassageId);
    }

    private static QuestionState StateOf(QuizAttemptAnswer answer, DateTime submittedAt)
    {
        if (answer.Question is not { } question)
            return QuestionState.Deleted;
        if (question.Prompt != answer.Prompt)
            return QuestionState.PromptChanged;
        return IsEdited(question, answer.GivenAnswer, answer.IsCorrect, submittedAt) ? QuestionState.Edited : QuestionState.Unchanged;
    }

    /// <summary>
    /// The question was saved since. An edit saved while the attempt was being graded is dated before it: the stored
    /// grade then gives it away.
    /// </summary>
    private static bool IsEdited(QuizQuestion question, string given, bool wasCorrect, DateTime submittedAt) =>
        question.UpdatedAt >= submittedAt || QuizGrading.IsCorrect(question, given) != wasCorrect;
}
