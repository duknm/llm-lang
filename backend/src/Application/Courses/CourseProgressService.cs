// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm kết quả theo từng bài quiz: danh sách bài, tỉ lệ đúng theo chương, thống kê từng câu
// 2026-12-29: xem lần làm có thêm lựa chọn, giải thích, chữ để nghe và bài đọc
// 2026-12-26: dùng LanguageResponse.From
// 2026-12-23: chấm lại câu trả lời để nhận ra đáp án bị sửa đúng lúc người học nộp bài
// 2026-12-23: tạo file

using System.Linq.Expressions;
using System.Numerics;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Courses;

/// <summary>
/// How the learners of a course are doing, for its owner and Admin. Read only.
/// The class is everyone enrolled except the owner; attempts by anyone else never count.
/// "Weak" means wrong in the learner's latest attempt at a quiz: retaking it correctly clears it.
/// Every method runs a fixed number of queries, whatever the number of learners or lessons.
/// </summary>
public class CourseProgressService(IAppDbContext db, ICurrentUser user)
{
    public const int MaxLearners = 500;
    public const int MaxClassWeakWords = 50;
    public const int MaxLearnerWeakWords = 100;
    public const int MaxRecentAttempts = 20;
    public const int MaxWrongAnswers = 5;

    private static readonly Expression<Func<QuizAttempt, LearnerAttemptItem>> ToAttemptItem = a => new LearnerAttemptItem(
        a.Id, a.Quiz.LessonId, a.Quiz.Lesson.Title, a.CreatedAt, a.CorrectCount, a.TotalCount,
        // Integer division: rounded down, like QuizGrading.ScorePercent.
        a.CorrectCount * 100 / a.TotalCount, a.Passed, false);

    private record CourseInfo(Guid Id, Guid OwnerId, string Title, LanguageResponse? Language);

    /// <summary>What answers are grouped by: the copied word, or the copied prompt when the question tests no word.</summary>
    private record WordKey(string Text, bool IsQuestion);

    private record WeakRow(Guid UserId, Guid LessonId, WordKey Key);

    private record AnsweredRow(Guid UserId, WordKey Key, int WrongCount);

    /// <summary>The attempts at one quiz that had the same number of questions: it changes when the quiz is edited.</summary>
    private record ScoreRow(
        Guid LessonId, int TotalCount, int Attempts, int CorrectSum, int LowestCorrect, int HighestCorrect, int Passed, DateTime LastAt);

    /// <summary>The learners who gave the same answer to one question, with the same grade.</summary>
    private record GivenRow(Guid QuestionId, string Text, bool IsCorrect, int Learners, DateTime FirstAt);

    public async Task<CourseLearnersResponse> GetLearnersAsync(Guid courseId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var enrollments = ClassEnrollments(course);
        var attempts = ClassAttempts(course);
        return new CourseLearnersResponse(
            await enrollments.CountAsync(ct),
            await SummarizeAsync(
                course, enrollments, attempts, await CourseOutline.GetLessonsAsync(db, courseId, ct),
                await GetWeakAsync(attempts, ct), ct));
    }

    /// <summary>The words most learners are still weak at.</summary>
    public async Task<CourseWeakWordsResponse> GetWeakWordsAsync(Guid courseId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var attempts = ClassAttempts(course);
        var lessons = await CourseOutline.GetLessonsAsync(db, courseId, ct);
        var weak = await GetWeakAsync(attempts, ct);
        var answered = await GetAnsweredAsync(attempts, ct);
        var answeredByKey = answered.ToLookup(a => a.Key);

        var items = weak.GroupBy(w => w.Key)
            .Select(g => new CourseWeakWordItem(
                g.Key.Text,
                g.Key.IsQuestion,
                g.Select(w => w.UserId).Distinct().Count(),
                answeredByKey[g.Key].Count(),
                answeredByKey[g.Key].Sum(a => a.WrongCount),
                LessonRefs(lessons, g)))
            .OrderByDescending(i => i.WeakLearners)
            // With equal WeakLearners, fewer people who tried means a higher share.
            .ThenBy(i => i.AttemptedLearners)
            .ThenBy(i => i.Text, StringComparer.Ordinal)
            .ThenBy(i => i.IsQuestion)
            .ToList();
        return new CourseWeakWordsResponse(
            course.Language,
            answered.Select(a => a.UserId).Distinct().Count(),
            items.Count,
            items.Take(MaxClassWeakWords).ToList());
    }

    public async Task<LearnerProgressResponse> GetLearnerAsync(Guid courseId, Guid userId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var attempts = ClassAttempts(course).Where(a => a.UserId == userId);
        var lessons = await CourseOutline.GetLessonsAsync(db, courseId, ct);
        var weak = await GetWeakAsync(attempts, ct);
        var learner = (await SummarizeAsync(
                course, ClassEnrollments(course).Where(e => e.UserId == userId), attempts, lessons, weak, ct))
            .SingleOrDefault() ?? throw new NotFoundException(ErrorMessages.LearnerNotFound);

        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, lessons, ct);
        var details = await db.Lessons.AsNoTracking()
            .Where(l => l.Chapter.CourseId == courseId)
            .Select(l => new { l.Id, ChapterTitle = l.Chapter.Title, HasQuiz = l.Quiz != null })
            .ToDictionaryAsync(l => l.Id, ct);
        var stats = await attempts
            .GroupBy(a => a.Quiz.LessonId)
            .Select(g => new { LessonId = g.Key, Count = g.Count(), Best = g.Max(a => a.CorrectCount * 100 / a.TotalCount) })
            .ToDictionaryAsync(s => s.LessonId, ct);
        var latest = await LatestOnly(attempts).Select(ToAttemptItem).ToDictionaryAsync(a => a.LessonId, ct);
        var latestIds = latest.Values.Select(a => a.Id).ToHashSet();
        var recent = await attempts
            .OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id)
            .Take(MaxRecentAttempts)
            .Select(ToAttemptItem)
            .ToListAsync(ct);

        var wrongCounts = (await GetAnsweredAsync(attempts, ct)).ToDictionary(a => a.Key, a => a.WrongCount);
        var weakWords = weak.GroupBy(w => w.Key)
            .Select(g => new LearnerWeakWordItem(
                g.Key.Text, g.Key.IsQuestion, wrongCounts.GetValueOrDefault(g.Key), LessonRefs(lessons, g)))
            .OrderByDescending(w => w.WrongCount)
            .ThenBy(w => w.Text, StringComparer.Ordinal)
            .ThenBy(w => w.IsQuestion)
            .ToList();

        return new LearnerProgressResponse(
            course.Title,
            course.Language,
            learner,
            lessons.Select(l =>
                {
                    var detail = details.GetValueOrDefault(l.Id);
                    var stat = stats.GetValueOrDefault(l.Id);
                    var last = latest.GetValueOrDefault(l.Id);
                    return new LearnerLessonItem(
                        l.Id, l.Title, detail?.ChapterTitle ?? string.Empty, completed.Contains(l.Id), detail?.HasQuiz ?? false,
                        stat?.Count ?? 0, stat?.Best, last?.ScorePercent, last?.SubmittedAt, last?.Id);
                })
                .ToList(),
            weakWords.Count,
            weakWords.Take(MaxLearnerWeakWords).ToList(),
            stats.Values.Sum(s => s.Count),
            recent.Select(a => a with { IsLatest = latestIds.Contains(a.Id) }).ToList());
    }

    public async Task<LearnerAttemptResponse> GetAttemptAsync(Guid courseId, Guid userId, Guid attemptId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        if (!await ClassEnrollments(course).AnyAsync(e => e.UserId == userId, ct))
            throw new NotFoundException(ErrorMessages.LearnerNotFound);

        var attempts = ClassAttempts(course).Where(a => a.UserId == userId && a.Id == attemptId);
        var attempt = await attempts.Select(ToAttemptItem).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.AttemptNotFound);

        // The order at that time was not stored: use the current one, with deleted questions last.
        var answers = await db.QuizAttemptAnswers.AsNoTracking()
            .Where(a => a.AttemptId == attemptId)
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

        return new LearnerAttemptResponse(
            course.Language,
            attempt with { IsLatest = await LatestOnly(attempts).AnyAsync(ct) },
            items,
            passages.OrderBy(p => passageIds.IndexOf(p.Id)).ToList());
    }

    /// <summary>How the class did at every quiz, and in every chapter.</summary>
    public async Task<CourseQuizzesResponse> GetQuizzesAsync(Guid courseId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var learnerCount = await ClassEnrollments(course).CountAsync(ct);
        var lessons = await db.Lessons.AsNoTracking()
            .Where(l => l.Chapter.CourseId == courseId && l.Quiz != null)
            .InCourseOrder()
            .Select(l => new { l.Id, l.Title, l.ChapterId, ChapterTitle = l.Chapter.Title })
            .ToListAsync(ct);
        var latest = LatestOnly(ClassAttempts(course));
        var scores = (await GetScoresAsync(latest, ct)).ToLookup(s => s.LessonId);
        // Not a sum over its quizzes: whoever took two of them is one learner.
        var learnersByChapter = await latest
            .GroupBy(a => a.Quiz.Lesson.ChapterId)
            .Select(g => new { ChapterId = g.Key, Learners = g.Select(a => a.UserId).Distinct().Count() })
            .ToDictionaryAsync(c => c.ChapterId, c => c.Learners, ct);

        var chapters = lessons.GroupBy(l => (l.ChapterId, l.ChapterTitle)).Select(chapter =>
            {
                var rows = chapter.SelectMany(l => scores[l.Id]).ToList();
                var correct = rows.Sum(r => r.CorrectSum);
                var total = rows.Sum(r => r.TotalCount * r.Attempts);
                return new ChapterScoreItem(
                    chapter.Key.ChapterId, chapter.Key.ChapterTitle, correct, total,
                    total == 0 ? 0 : (int)(correct * 100L / total), learnersByChapter.GetValueOrDefault(chapter.Key.ChapterId));
            })
            .Where(c => c.TotalCount > 0)
            .ToList();
        return new CourseQuizzesResponse(
            learnerCount,
            lessons.Select(l =>
                {
                    var rows = scores[l.Id].ToList();
                    return new CourseQuizItem(
                        l.Id, l.Title, l.ChapterId, l.ChapterTitle, rows.Sum(r => r.Attempts), rows.Sum(r => r.Passed),
                        AveragePercent(rows), rows.Max(r => (DateTime?)r.LastAt));
                })
                .ToList(),
            chapters);
    }

    /// <summary>One quiz: who took it, who did not, and what the class answered to each question.</summary>
    public async Task<CourseQuizResponse> GetQuizAsync(Guid courseId, Guid lessonId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var quiz = await db.Quizzes.AsNoTracking()
            .Where(q => q.LessonId == lessonId && q.Lesson.Chapter.CourseId == courseId)
            .Select(q => new { q.Id, q.PassPercent, q.Lesson.Title })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound);

        var enrollments = ClassEnrollments(course);
        var learnerCount = await enrollments.CountAsync(ct);
        var latest = LatestOnly(ClassAttempts(course).Where(a => a.QuizId == quiz.Id));
        var scores = await GetScoresAsync(latest, ct);
        var attempted = await latest
            .Join(enrollments, a => a.UserId, e => e.UserId, (a, e) => new { Attempt = a, EnrolledAt = e.CreatedAt })
            .OrderBy(x => x.EnrolledAt).ThenBy(x => x.Attempt.UserId)
            .Take(MaxLearners)
            .Select(x => new QuizLearnerItem(
                x.Attempt.UserId, x.Attempt.User.DisplayName, x.Attempt.User.Email, x.Attempt.Id, x.Attempt.CreatedAt,
                x.Attempt.CorrectCount * 100 / x.Attempt.TotalCount, x.Attempt.Passed,
                db.QuizAttempts.Where(b => b.QuizId == quiz.Id && b.UserId == x.Attempt.UserId).Max(b => b.CorrectCount * 100 / b.TotalCount),
                db.QuizAttempts.Count(b => b.QuizId == quiz.Id && b.UserId == x.Attempt.UserId)))
            .ToListAsync(ct);
        var notAttempted = await enrollments
            .Where(e => !db.QuizAttempts.Any(a => a.QuizId == quiz.Id && a.UserId == e.UserId))
            .OrderBy(e => e.CreatedAt).ThenBy(e => e.UserId)
            .Take(MaxLearners)
            .Select(e => new LearnerRef(e.UserId, e.User.DisplayName, e.User.Email))
            .ToListAsync(ct);

        var questions = await db.QuizQuestions.AsNoTracking()
            .Where(q => q.QuizId == quiz.Id)
            .OrderBy(q => q.OrderIndex).ThenBy(q => q.Id)
            .ToListAsync(ct);
        var passages = await db.QuizPassages.AsNoTracking()
            .Where(p => p.QuizId == quiz.Id)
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

        return new CourseQuizResponse(
            course.Language, lessonId, quiz.Title, quiz.PassPercent, learnerCount,
            scores.Sum(s => s.Attempts),
            scores.Sum(s => s.Passed),
            AveragePercent(scores),
            scores.Max(s => (int?)QuizGrading.ScorePercent(s.HighestCorrect, s.TotalCount)),
            scores.Min(s => (int?)QuizGrading.ScorePercent(s.LowestCorrect, s.TotalCount)),
            attempted,
            notAttempted,
            questions.Select(q => ToQuestionStats(q, givenByQuestion[q.Id].ToList())).ToList(),
            // In the order of their questions; one without any is not part of the quiz.
            questions.Select(q => q.PassageId).OfType<Guid>().Distinct().Where(passages.ContainsKey).Select(id => passages[id]).ToList());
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
                .GroupBy(g => QuizGrading.NormalizeTyped(g.Text))
                // Shown as most of them wrote it.
                .Select(g => new AnswerCountItem(
                    g.OrderByDescending(r => r.Learners).ThenBy(r => r.Text, StringComparer.Ordinal).First().Text, Count(g)))
                .OrderByDescending(a => a.Learners).ThenBy(a => a.Text, StringComparer.Ordinal)
                .Take(MaxWrongAnswers)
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

    private async Task<CourseInfo> RequireCourseAsync(Guid id, CancellationToken ct)
    {
        user.RequireEditor();
        var course = await db.Courses.AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new CourseInfo(
                c.Id, c.OwnerId, c.Title,
                c.Language == null ? null : LanguageResponse.From(c.Language)))
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.CourseNotFound);
        user.EnsureCanEdit(course.OwnerId);
        return course;
    }

    private IQueryable<Enrollment> ClassEnrollments(CourseInfo course) =>
        db.Enrollments.AsNoTracking().Where(e => e.CourseId == course.Id && e.UserId != course.OwnerId);

    /// <summary>Every number about quizzes starts here: this course only, and only its enrolled learners.</summary>
    private IQueryable<QuizAttempt> ClassAttempts(CourseInfo course) =>
        db.QuizAttempts.AsNoTracking().Where(a =>
            a.Quiz.Lesson.Chapter.CourseId == course.Id
            && a.UserId != course.OwnerId
            && db.Enrollments.Any(e => e.CourseId == course.Id && e.UserId == a.UserId));

    /// <summary>
    /// Keeps each learner's latest attempt at each quiz. Attempts at the same moment are decided by id, always by the
    /// database: the same order as ORDER BY created_at DESC, id DESC.
    /// </summary>
    private IQueryable<QuizAttempt> LatestOnly(IQueryable<QuizAttempt> attempts) =>
        attempts.Where(a => !db.QuizAttempts.Any(b =>
            b.UserId == a.UserId && b.QuizId == a.QuizId
            && (b.CreatedAt > a.CreatedAt || (b.CreatedAt == a.CreatedAt && b.Id.CompareTo(a.Id) > 0))));

    /// <summary>Everything the averages need, in a few rows per quiz. Shared, so that every page has the same numbers.</summary>
    private static Task<List<ScoreRow>> GetScoresAsync(IQueryable<QuizAttempt> latest, CancellationToken ct) =>
        latest.GroupBy(a => new { a.Quiz.LessonId, a.TotalCount })
            .Select(g => new ScoreRow(
                g.Key.LessonId, g.Key.TotalCount, g.Count(), g.Sum(a => a.CorrectCount),
                g.Min(a => a.CorrectCount), g.Max(a => a.CorrectCount), g.Count(a => a.Passed), g.Max(a => a.CreatedAt)))
            .ToListAsync(ct);

    /// <summary>
    /// The mean of everyone's percentage, rounded down once. In whole numbers: as fractions, 1/3 and 2/3 could add up to
    /// a little less than 1, and give 49% instead of 50%.
    /// </summary>
    private static int? AveragePercent(IReadOnlyCollection<ScoreRow> scores)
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

    /// <summary>What each learner is still weak at, per lesson. A word asked several times in one quiz gives one row.</summary>
    private async Task<List<WeakRow>> GetWeakAsync(IQueryable<QuizAttempt> attempts, CancellationToken ct)
    {
        var rows = await LatestOnly(attempts)
            .SelectMany(a => a.Answers, (a, x) => new
            {
                a.UserId, a.Quiz.LessonId, Text = x.WordText ?? x.Prompt, IsQuestion = x.WordText == null, x.IsCorrect,
            })
            .Where(x => !x.IsCorrect)
            .Select(x => new { x.UserId, x.LessonId, x.Text, x.IsQuestion })
            .Distinct()
            .ToListAsync(ct);
        return rows.Select(r => new WeakRow(r.UserId, r.LessonId, new WordKey(r.Text, r.IsQuestion))).ToList();
    }

    /// <summary>Everything each learner was ever asked, one row per word, with how often they got it wrong.</summary>
    private static async Task<List<AnsweredRow>> GetAnsweredAsync(IQueryable<QuizAttempt> attempts, CancellationToken ct)
    {
        var rows = await attempts
            .SelectMany(a => a.Answers, (a, x) => new
            {
                a.UserId, Text = x.WordText ?? x.Prompt, IsQuestion = x.WordText == null, x.IsCorrect,
            })
            .GroupBy(x => new { x.UserId, x.Text, x.IsQuestion })
            .Select(g => new { g.Key.UserId, g.Key.Text, g.Key.IsQuestion, WrongCount = g.Count(x => !x.IsCorrect) })
            .ToListAsync(ct);
        return rows.Select(r => new AnsweredRow(r.UserId, new WordKey(r.Text, r.IsQuestion), r.WrongCount)).ToList();
    }

    /// <summary>Shared by the class and the learner page, so that their numbers always agree.</summary>
    private async Task<IReadOnlyList<CourseLearnerResponse>> SummarizeAsync(
        CourseInfo course,
        IQueryable<Enrollment> enrollments,
        IQueryable<QuizAttempt> attempts,
        IReadOnlyList<OutlineLesson> lessons,
        IReadOnlyList<WeakRow> weak,
        CancellationToken ct)
    {
        var learners = await enrollments
            .OrderBy(e => e.CreatedAt).ThenBy(e => e.UserId)
            .Take(MaxLearners)
            .Select(e => new { e.UserId, e.User.DisplayName, e.User.Email, EnrolledAt = e.CreatedAt })
            .ToListAsync(ct);
        var userIds = learners.Select(l => l.UserId).ToList();

        var completed = await CourseOutline.GetCompletedLessonIdsByUserAsync(db, userIds, lessons.Select(l => l.Id).ToList(), ct);
        var lastAttempts = await attempts
            .GroupBy(a => a.UserId)
            .Select(g => new { UserId = g.Key, At = g.Max(a => a.CreatedAt) })
            .ToDictionaryAsync(x => x.UserId, x => (DateTime?)x.At, ct);
        var lastCompletions = await db.LessonProgress.AsNoTracking()
            .Where(p => userIds.Contains(p.UserId) && p.Lesson.Chapter.CourseId == course.Id)
            .GroupBy(p => p.UserId)
            .Select(g => new { UserId = g.Key, At = g.Max(p => p.CreatedAt) })
            .ToDictionaryAsync(x => x.UserId, x => (DateTime?)x.At, ct);
        var weakKeys = weak.Select(w => (w.UserId, w.Key)).Distinct().ToLookup(w => w.UserId, w => w.Key);

        return learners.Select(l =>
            {
                var done = completed[l.UserId].Count;
                return new CourseLearnerResponse(
                    l.UserId, l.DisplayName, l.Email, l.EnrolledAt, done, lessons.Count,
                    CourseOutline.ProgressPercent(done, lessons.Count),
                    // Max skips nulls.
                    new[] { lastAttempts.GetValueOrDefault(l.UserId), lastCompletions.GetValueOrDefault(l.UserId) }.Max(),
                    weakKeys[l.UserId].Count(k => !k.IsQuestion),
                    weakKeys[l.UserId].Count(k => k.IsQuestion));
            })
            .ToList();
    }

    private static IReadOnlyList<LessonRef> LessonRefs(IReadOnlyList<OutlineLesson> lessons, IEnumerable<WeakRow> weak)
    {
        var ids = weak.Select(w => w.LessonId).ToHashSet();
        return lessons.Where(l => ids.Contains(l.Id)).Select(l => new LessonRef(l.Id, l.Title)).ToList();
    }
}
