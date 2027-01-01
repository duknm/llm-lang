// LỊCH SỬ THAY ĐỔI
// 2027-01-01: danh sách quiz có số câu theo loại và bài đọc; thêm GetWrongSharesAsync để ghép đề
// 2026-12-29: lần học gần nhất tính cả bài tập về nhà, xem được lần làm bài về nhà; chuyển phần đọc kết quả quiz sang QuizResults
// 2026-12-29: thêm kết quả theo từng bài quiz: danh sách bài, tỉ lệ đúng theo chương, thống kê từng câu
// 2026-12-29: xem lần làm có thêm lựa chọn, giải thích, chữ để nghe và bài đọc
// 2026-12-26: dùng LanguageResponse.From
// 2026-12-23: chấm lại câu trả lời để nhận ra đáp án bị sửa đúng lúc người học nộp bài
// 2026-12-23: tạo file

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
/// Homework has pages of its own (AssignmentManageService): here it only counts for LastActivityAt.
/// Every method runs a fixed number of queries, whatever the number of learners or lessons.
/// </summary>
public class CourseProgressService(IAppDbContext db, ICurrentUser user)
{
    public const int MaxLearners = 500;
    public const int MaxClassWeakWords = 50;
    public const int MaxLearnerWeakWords = 100;
    public const int MaxRecentAttempts = 20;
    public const int MaxWrongAnswers = 5;

    private record CourseInfo(Guid Id, Guid OwnerId, string Title, LanguageResponse? Language);

    /// <summary>What answers are grouped by: the copied word, or the copied prompt when the question tests no word.</summary>
    private record WordKey(string Text, bool IsQuestion);

    private record WeakRow(Guid UserId, Guid LessonId, WordKey Key);

    private record AnsweredRow(Guid UserId, WordKey Key, int WrongCount);

    public async Task<CourseLearnersResponse> GetLearnersAsync(Guid courseId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var enrollments = ClassEnrollments(course);
        var attempts = ClassAttempts(course);
        return new CourseLearnersResponse(
            await enrollments.CountAsync(ct),
            await SummarizeAsync(
                course, enrollments, await CourseOutline.GetLessonsAsync(db, courseId, ct),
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
                course, ClassEnrollments(course).Where(e => e.UserId == userId), lessons, weak, ct))
            .SingleOrDefault() ?? throw new NotFoundException(ErrorMessages.LearnerNotFound);

        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, lessons, ct);
        var details = await db.Lessons.AsNoTracking()
            .Where(l => l.Chapter.CourseId == courseId)
            .Select(l => new { l.Id, ChapterTitle = l.Chapter.Title, HasQuiz = l.Quiz != null })
            .ToDictionaryAsync(l => l.Id, ct);
        var stats = await attempts
            .GroupBy(a => a.Quiz.LessonId)
            .Select(g => new { LessonId = g.Key, Count = g.Count(), Best = g.Max(a => a.CorrectCount * 100 / a.TotalCount) })
            .ToDictionaryAsync(s => s.LessonId!.Value, ct);
        var latest = await QuizResults.LatestOnly(db, attempts).Select(QuizResults.ToAttemptItem)
            .ToDictionaryAsync(a => a.LessonId!.Value, ct);
        var latestIds = latest.Values.Select(a => a.Id).ToHashSet();
        var recent = await attempts
            .OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id)
            .Take(MaxRecentAttempts)
            .Select(QuizResults.ToAttemptItem)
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

    /// <summary>Also an attempt at homework of this course.</summary>
    public async Task<LearnerAttemptResponse> GetAttemptAsync(Guid courseId, Guid userId, Guid attemptId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        if (!await ClassEnrollments(course).AnyAsync(e => e.UserId == userId, ct))
            throw new NotFoundException(ErrorMessages.LearnerNotFound);

        var attempts = AllAttempts(course).Where(a => a.UserId == userId && a.Id == attemptId);
        var attempt = await attempts.Select(QuizResults.ToAttemptItem).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.AttemptNotFound);

        var (items, passages) = await QuizResults.ReadAnswersAsync(db, attempt, ct);
        return new LearnerAttemptResponse(
            course.Language,
            attempt with { IsLatest = await QuizResults.LatestOnly(db, attempts).AnyAsync(ct) },
            items,
            passages);
    }

    /// <summary>How the class did at every quiz, and in every chapter.</summary>
    public async Task<CourseQuizzesResponse> GetQuizzesAsync(Guid courseId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var learnerCount = await ClassEnrollments(course).CountAsync(ct);
        var lessons = await db.Lessons.AsNoTracking()
            .Where(l => l.Chapter.CourseId == courseId && l.Quiz != null)
            .InCourseOrder()
            .Select(l => new { l.Id, l.Title, l.ChapterId, ChapterTitle = l.Chapter.Title, QuizId = l.Quiz!.Id })
            .ToListAsync(ct);
        var latest = QuizResults.LatestOnly(db, ClassAttempts(course));
        var scores = (await QuizResults.GetScoresAsync(latest, ct)).ToLookup(s => s.QuizId);
        // Not a sum over its quizzes: whoever took two of them is one learner.
        var learnersByChapter = await latest
            .GroupBy(a => a.Quiz.Lesson!.ChapterId)
            .Select(g => new { ChapterId = g.Key, Learners = g.Select(a => a.UserId).Distinct().Count() })
            .ToDictionaryAsync(c => c.ChapterId, c => c.Learners, ct);

        var groups = (await db.QuizQuestions.AsNoTracking()
                .Where(q => q.Quiz.Lesson!.Chapter.CourseId == courseId)
                .GroupBy(q => new { q.QuizId, q.PassageId, q.Type })
                .Select(g => new { g.Key.QuizId, g.Key.PassageId, g.Key.Type, Count = g.Count() })
                .ToListAsync(ct))
            .ToLookup(g => g.QuizId);

        var chapters = lessons.GroupBy(l => (l.ChapterId, l.ChapterTitle)).Select(chapter =>
            {
                var rows = chapter.SelectMany(l => scores[l.QuizId]).ToList();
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
                    var rows = scores[l.QuizId].ToList();
                    return new CourseQuizItem(
                        l.Id, l.Title, l.ChapterId, l.ChapterTitle, rows.Sum(r => r.Attempts), rows.Sum(r => r.Passed),
                        QuizResults.AveragePercent(rows), rows.Max(r => (DateTime?)r.LastAt),
                        groups[l.QuizId].OrderBy(g => g.Type)
                            // Without a passage, every type is a group of its own.
                            .GroupBy(g => (g.PassageId, Type: g.PassageId is null ? g.Type : (QuizQuestionType?)null))
                            .Select(g => new QuestionGroupItem(g.Key.PassageId is not null, g.Sum(t => t.Count), g.Select(t => t.Type).ToList()))
                            .ToList());
                })
                .ToList(),
            chapters);
    }

    /// <summary>For each question of these quizzes that the class has answered: how much of the class got it wrong, from 0 to 1.</summary>
    public async Task<Dictionary<Guid, double>> GetWrongSharesAsync(Guid courseId, IReadOnlyCollection<Guid> quizIds, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        return await QuizResults.GetWrongSharesAsync(
            QuizResults.LatestOnly(db, ClassAttempts(course).Where(a => quizIds.Contains(a.QuizId))), ct);
    }

    /// <summary>One quiz: who took it, who did not, and what the class answered to each question.</summary>
    public async Task<CourseQuizResponse> GetQuizAsync(Guid courseId, Guid lessonId, CancellationToken ct)
    {
        var course = await RequireCourseAsync(courseId, ct);
        var quiz = await db.Quizzes.AsNoTracking()
            .Where(q => q.LessonId == lessonId && q.Lesson!.Chapter.CourseId == courseId)
            .Select(q => new { q.Id, q.PassPercent, q.Lesson!.Title })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.QuizNotFound);

        var enrollments = ClassEnrollments(course);
        var learnerCount = await enrollments.CountAsync(ct);
        var latest = QuizResults.LatestOnly(db, ClassAttempts(course).Where(a => a.QuizId == quiz.Id));
        var scores = await QuizResults.GetScoresAsync(latest, ct);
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

        var (questions, passages) = await QuizResults.GetQuestionStatsAsync(db, quiz.Id, latest, ct);
        return new CourseQuizResponse(
            course.Language, lessonId, quiz.Title, quiz.PassPercent, learnerCount,
            scores.Sum(s => s.Attempts),
            scores.Sum(s => s.Passed),
            QuizResults.AveragePercent(scores),
            scores.Max(s => (int?)QuizGrading.ScorePercent(s.HighestCorrect, s.TotalCount)),
            scores.Min(s => (int?)QuizGrading.ScorePercent(s.LowestCorrect, s.TotalCount)),
            attempted,
            notAttempted,
            questions,
            passages);
    }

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

    /// <summary>
    /// Every number about quizzes starts here: the lessons of this course only, and only its enrolled learners. An attempt at
    /// homework has no lesson, so it never counts.
    /// </summary>
    private IQueryable<QuizAttempt> ClassAttempts(CourseInfo course) =>
        OfClass(course, db.QuizAttempts.Where(a => a.Quiz.Lesson!.Chapter.CourseId == course.Id));

    /// <summary>With the homework of the course. Slower without another filter: the database cannot start from the course.</summary>
    private IQueryable<QuizAttempt> AllAttempts(CourseInfo course) =>
        OfClass(course, db.QuizAttempts.Where(a =>
            a.Quiz.Lesson!.Chapter.CourseId == course.Id || a.Quiz.Assignment!.CourseId == course.Id));

    private IQueryable<QuizAttempt> OfClass(CourseInfo course, IQueryable<QuizAttempt> attempts) =>
        attempts.AsNoTracking().Where(a =>
            a.UserId != course.OwnerId
            && db.Enrollments.Any(e => e.CourseId == course.Id && e.UserId == a.UserId));

    /// <summary>What each learner is still weak at, per lesson. A word asked several times in one quiz gives one row.</summary>
    private async Task<List<WeakRow>> GetWeakAsync(IQueryable<QuizAttempt> attempts, CancellationToken ct)
    {
        var rows = await QuizResults.LatestOnly(db, attempts)
            .SelectMany(a => a.Answers, (a, x) => new
            {
                a.UserId, LessonId = a.Quiz.LessonId!.Value, Text = x.WordText ?? x.Prompt, IsQuestion = x.WordText == null, x.IsCorrect,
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
        // Homework too: whoever only does that is still active.
        var lastAttempts = await AllAttempts(course)
            .Where(a => userIds.Contains(a.UserId))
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
