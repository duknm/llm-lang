// LỊCH SỬ THAY ĐỔI
// 2027-01-01: gửi lại sau khi câu đã sửa thì 409; revision có tiêu đề bài đọc; bản chép của một bài đọc là một; trả nextDueAt của cả sổ và từng khóa
// 2026-12-31: tạo file, sổ câu sai tính từ các lần làm quiz, bài về nhà và lượt làm lại

using System.Security.Cryptography;
using System.Text.Json;
using Llm.Application.Abstractions;
using Llm.Application.Assignments;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Mistakes.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Mistakes;

/// <summary>
/// The questions the caller has answered wrong and not yet right often enough. Nothing is stored about that: it is worked
/// out from every answer they gave. Everything here starts from VisibleQuizzesAsync, with no exception for Author or Admin.
/// </summary>
public class MistakeService(IAppDbContext db, ICurrentUser user, TimeProvider clock)
{
    public const int MaxItems = 300;
    public const int PracticeSize = 20;

    /// <summary>A quiz whose answers count, and where it is.</summary>
    private record Source(
        Guid QuizId, Guid CourseId, string CourseTitle, LanguageResponse? Language, Guid? LessonId, Guid? AssignmentId, string Title);

    private record GivenRow(Guid QuestionId, string GivenAnswer, bool IsCorrect, DateTime At);

    /// <summary>The same question in one or more quizzes of a course, with all answers to it, oldest first.</summary>
    private record Entry(
        string Revision, IReadOnlyList<QuizQuestion> Questions, IReadOnlyList<GivenRow> Given, IReadOnlyList<AnswerEvent> Events,
        MistakeState? State);

    /// <summary>An entry that is in the book. Question is the one that was answered wrong last.</summary>
    private record Mistake(Entry Entry, MistakeState State, Source Source, QuizQuestion Question)
    {
        public GivenRow Wrong => Entry.Given[State.LastWrongIndex];
    }

    /// <param name="Passages">By the id of every copy. Copies of a passage are one object, with the id of one of them.</param>
    private record Book(DateTime Now, IReadOnlyList<Mistake> Mistakes, int RememberedCount, IReadOnlyDictionary<Guid, QuizPassageResponse> Passages)
    {
        public QuizPassageResponse? PassageOf(Mistake m) => m.Question.PassageId is { } id ? Passages[id] : null;
    }

    /// <summary>The latest mistakes first.</summary>
    public async Task<MistakesResponse> GetAsync(CancellationToken ct)
    {
        var book = await ReadBookAsync(null, ct);
        return ToResponse(book, book.Mistakes
            .OrderByDescending(m => m.Wrong.At).ThenBy(m => m.Question.QuizId).ThenBy(m => m.Question.OrderIndex)
            .Take(MaxItems));
    }

    /// <summary>
    /// What to answer now: the questions that have waited longest first, each with the others of its passage. Chosen here,
    /// because the oldest ones may not fit into the list of GetAsync.
    /// </summary>
    public async Task<MistakesResponse> GetPracticeAsync(Guid? courseId, CancellationToken ct)
    {
        var book = await ReadBookAsync(courseId, ct);
        return ToResponse(book, book.Mistakes
            .Where(m => m.State.IsDue(book.Now))
            .OrderBy(m => m.Entry.Given[^1].At).ThenBy(m => m.Question.QuizId).ThenBy(m => m.Question.OrderIndex)
            // Groups keep the order of their first question.
            .GroupBy(m => book.PassageOf(m)?.Id ?? m.Question.Id)
            .SelectMany(g => g)
            .Take(PracticeSize));
    }

    public async Task<MistakeSummaryResponse> GetSummaryAsync(CancellationToken ct)
    {
        var (now, mistakes, _, _) = await ReadBookAsync(null, ct);
        return new MistakeSummaryResponse(
            mistakes.Count, mistakes.Count(m => m.State.IsDue(now)), NextDueAt(mistakes, now), now);
    }

    private static DateTime? NextDueAt(IEnumerable<Mistake> mistakes, DateTime now) =>
        mistakes.Where(m => !m.State.IsDue(now)).Min(m => m.State.RetryAt);

    /// <summary>
    /// Grades and stores one answer to a question in the book, or gives back the one that has this Id already. Reads only
    /// the question and its copies.
    /// </summary>
    public async Task<CheckMistakeResponse> CheckAsync(Guid questionId, CheckMistakeRequest request, CancellationToken ct)
    {
        var userId = UserId();
        var now = Now();
        for (var isRetry = false; ; isRetry = true)
        {
            var (_, entries, _) = await ReadEntriesAsync(userId, now, null, questionId, ct);
            var entry = entries.SingleOrDefault(e => e.Questions.Any(q => q.Id == questionId))
                ?? throw new NotFoundException(ErrorMessages.MistakeNotFound);
            var question = entry.Questions.Single(q => q.Id == questionId);

            var stored = await db.MistakeAnswers.AsNoTracking().SingleOrDefaultAsync(a => a.Id == request.Id, ct);
            // The same for the code of someone else as for one of another question.
            if (stored is not null && (stored.UserId != userId || stored.QuestionId != questionId))
                throw new BadRequestException(ErrorMessages.MistakeAnswerIdInvalid);
            // Also when it is stored: the learner still sees the old question, which the answers of today do not belong to.
            if (request.Revision != entry.Revision)
                throw new ConflictException(ErrorMessages.MistakeChanged, ErrorCodes.QuizChanged);
            // Before looking whether it is in the book: the first try may have taken it out.
            if (stored is not null)
                return ToCheckResponse(question, stored, entry.State, now);

            if (entry.State is null or { HasLeft: true })
                throw new NotFoundException(ErrorMessages.MistakeNotFound);
            var given = request.Answer!;
            if (question.Type == QuizQuestionType.SingleChoice && !question.Options.Contains(given))
                throw new ConflictException(ErrorMessages.MistakeChanged, ErrorCodes.QuizChanged);

            var answer = new MistakeAnswer
            {
                Id = request.Id,
                UserId = userId,
                QuestionId = questionId,
                Prompt = question.Prompt,
                GivenAnswer = given,
                IsCorrect = QuizGrading.IsCorrect(question, given),
                CreatedAt = now,
            };
            db.MistakeAnswers.Add(answer);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            // A request with the same Id was faster, or the author has just deleted the question. Reading again tells.
            catch (DbUpdateException) when (!isRetry)
            {
                db.MistakeAnswers.Remove(answer); // Never saved, so this only makes EF forget it.
                continue;
            }
            return ToCheckResponse(
                question, answer, MistakeRules.StateOf([.. entry.Events, new AnswerEvent(now, answer.IsCorrect)]), now);
        }
    }

    private static CheckMistakeResponse ToCheckResponse(QuizQuestion question, MistakeAnswer answer, MistakeState? state, DateTime now) =>
        new(answer.IsCorrect, answer.GivenAnswer, question.Answers, question.Explanation,
            state?.RightCount ?? 0, state?.RetryAt, state is null or { HasLeft: true }, now);

    private static MistakesResponse ToResponse(Book book, IEnumerable<Mistake> shown)
    {
        var items = shown.ToList();
        return new MistakesResponse(
            book.Mistakes.Count, book.Mistakes.Count(m => m.State.IsDue(book.Now)), NextDueAt(book.Mistakes, book.Now),
            book.RememberedCount, book.Now,
            book.Mistakes.GroupBy(m => m.Source.CourseId)
                .Select(g => new MistakeCourseItem(
                    g.Key, g.First().Source.CourseTitle, g.First().Source.Language, g.Count(), g.Count(m => m.State.IsDue(book.Now)),
                    NextDueAt(g, book.Now)))
                .OrderBy(c => c.Title, StringComparer.Ordinal).ThenBy(c => c.Id)
                .ToList(),
            items.Select(book.PassageOf).OfType<QuizPassageResponse>().Distinct().ToList(),
            items.Select(m => new MistakeItem(
                m.Question.Id, m.Source.CourseId, m.Source.LessonId, m.Source.AssignmentId, m.Source.Title,
                m.Question.Type, m.Question.Prompt, m.Question.AudioText, m.Question.WordText, m.Question.Options,
                m.Question.Answers, m.Question.Explanation, book.PassageOf(m)?.Id,
                m.Wrong.GivenAnswer, m.Wrong.At, m.State.RightCount, m.State.RetryAt, m.Entry.Revision)).ToList());
    }

    private async Task<Book> ReadBookAsync(Guid? courseId, CancellationToken ct)
    {
        var now = Now();
        var (sources, entries, passages) = await ReadEntriesAsync(UserId(), now, courseId, null, ct);
        var mistakes = entries
            .Where(e => e.State is { HasLeft: false })
            .Select(e =>
            {
                var question = e.Questions.Single(q => q.Id == e.Given[e.State!.LastWrongIndex].QuestionId);
                return new Mistake(e, e.State!, sources[question.QuizId], question);
            })
            .ToList();
        var shared = passages.Values
            .GroupBy(p => (p.Title, p.Content))
            .SelectMany(copies => copies, (copies, p) => (p.Id, Shown: copies.MinBy(c => c.Id)!))
            .ToDictionary(x => x.Id, x => x.Shown);
        return new Book(now, mistakes, entries.Count(e => e.State is { HasLeft: true }), shared);
    }

    /// <summary>
    /// The quizzes whose answers count for this learner now; every query about the book starts here. The course is
    /// published, they are in it, and it is not their own; homework is still theirs to do.
    /// Homework that hides its answers is left out with everything answered there, also what was right: a question that
    /// comes into the book or leaves it would tell. A lesson that is locked again keeps its questions.
    /// </summary>
    private async Task<IReadOnlyDictionary<Guid, Source>> VisibleQuizzesAsync(Guid userId, DateTime now, Guid? courseId, CancellationToken ct)
    {
        var ofLessons = await db.Quizzes.AsNoTracking()
            .Where(q => q.LessonId != null
                && q.Lesson!.Chapter.Course.Status == CourseStatus.Published
                && q.Lesson.Chapter.Course.OwnerId != userId
                && (courseId == null || q.Lesson.Chapter.CourseId == courseId)
                && db.Enrollments.Any(e => e.UserId == userId && e.CourseId == q.Lesson.Chapter.CourseId)
                && db.QuizAttempts.Any(a => a.UserId == userId && a.QuizId == q.Id))
            .Select(q => new Source(
                q.Id, q.Lesson!.Chapter.CourseId, q.Lesson.Chapter.Course.Title,
                q.Lesson.Chapter.Course.Language == null ? null : LanguageResponse.From(q.Lesson.Chapter.Course.Language),
                q.LessonId, null, q.Lesson.Title))
            .ToListAsync(ct);

        var ofHomework = await db.AssignedLearners()
            .Where(x => x.User.Id == userId
                && x.Assignment.Course.Status == CourseStatus.Published
                && (courseId == null || x.Assignment.CourseId == courseId)
                && db.QuizAttempts.Any(a => a.UserId == userId && a.QuizId == x.Assignment.Quiz!.Id))
            .Select(x => new
            {
                Terms = new AssignmentTerms(x.DueAt, x.Assignment.AllowLate, x.Assignment.MaxAttempts, x.Assignment.ShowAnswersAfterDue),
                Source = new Source(
                    x.Assignment.Quiz!.Id, x.Assignment.CourseId, x.Assignment.Course.Title,
                    x.Assignment.Course.Language == null ? null : LanguageResponse.From(x.Assignment.Course.Language),
                    null, x.Assignment.Id, x.Assignment.Title),
            })
            .ToListAsync(ct);

        return ofLessons.Concat(ofHomework.Where(x => x.Terms.AnswersOpenAt(now) is null).Select(x => x.Source))
            .ToDictionary(s => s.QuizId);
    }

    /// <summary>
    /// Questions the learner has answered wrong at some time, together with their copies in the same course; with
    /// questionId, only that question and its copies, wrong or not. Always the same number of queries.
    /// </summary>
    private async Task<(IReadOnlyDictionary<Guid, Source> Sources, IReadOnlyList<Entry> Entries, IReadOnlyDictionary<Guid, QuizPassageResponse> Passages)>
        ReadEntriesAsync(Guid userId, DateTime now, Guid? courseId, Guid? questionId, CancellationToken ct)
    {
        var sources = await VisibleQuizzesAsync(userId, now, courseId, ct);
        var quizIds = sources.Keys.ToList();

        // Answers to another prompt belong to another question.
        var ofAttempts = db.QuizAttemptAnswers.AsNoTracking()
            .Where(a => a.Attempt.UserId == userId && a.Question!.Prompt == a.Prompt);
        var questions = db.QuizQuestions.AsNoTracking().Where(q => quizIds.Contains(q.QuizId));
        // Not yet what makes a copy, which is up to RevisionOf: only what the database can compare. Without ofAttempts: its
        // prompts make PostgreSQL expect one row and compare every question with every answer. A few questions too many do no harm.
        questions = questionId is null
            ? questions.Where(q => db.QuizAttemptAnswers.Any(a =>
                a.Attempt.UserId == userId && !a.IsCorrect && quizIds.Contains(a.Attempt.QuizId) && a.Prompt == q.Prompt))
            : questions.Where(q => db.QuizQuestions.Any(x =>
                x.Id == questionId && x.Type == q.Type && x.Prompt == q.Prompt && x.AudioText == q.AudioText));
        var candidates = await questions.ToListAsync(ct);

        var passageIds = candidates.Select(q => q.PassageId).OfType<Guid>().Distinct().ToList();
        var passages = await db.QuizPassages.AsNoTracking()
            .Where(p => passageIds.Contains(p.Id))
            .Select(p => new QuizPassageResponse(p.Id, p.Title, p.Content, p.Source))
            .ToDictionaryAsync(p => p.Id, ct);

        var groups = candidates
            // Its passage was deleted between the two queries: the question is just being edited.
            .Where(q => q.PassageId is null || passages.ContainsKey(q.PassageId.Value))
            .GroupBy(q => (sources[q.QuizId].CourseId, Revision: RevisionOf(q, q.PassageId is { } id ? passages[id] : null)))
            .Where(g => questionId is null || g.Any(q => q.Id == questionId))
            .ToList();

        var questionIds = groups.SelectMany(g => g).Select(q => q.Id).ToList();
        // Put in order by the database, which does not sort ids like C# does.
        var given = await ofAttempts
            .Where(a => a.QuestionId != null && questionIds.Contains(a.QuestionId.Value))
            .Select(a => new { QuestionId = a.QuestionId!.Value, a.GivenAnswer, a.IsCorrect, At = a.Attempt.CreatedAt, a.Id })
            .Concat(db.MistakeAnswers
                .Where(a => a.UserId == userId && questionIds.Contains(a.QuestionId) && a.Question.Prompt == a.Prompt)
                .Select(a => new { a.QuestionId, a.GivenAnswer, a.IsCorrect, At = a.CreatedAt, a.Id }))
            .OrderBy(a => a.At).ThenBy(a => a.Id)
            .Select(a => new GivenRow(a.QuestionId, a.GivenAnswer, a.IsCorrect, a.At))
            .ToListAsync(ct);

        var groupOf = groups.SelectMany(g => g, (g, q) => (g, q.Id)).ToDictionary(x => x.Id, x => x.g);
        var givenOf = given.ToLookup(row => groupOf[row.QuestionId]);
        var entries = groups.Select(g =>
        {
            var rows = givenOf[g].ToList();
            // What was right stays right. What was wrong may be right by the answers of today: the author has corrected them.
            var events = rows.Select(r => new AnswerEvent(r.At, r.IsCorrect || QuizGrading.IsCorrect(g.First(), r.GivenAnswer))).ToList();
            return new Entry(g.Key.Revision, g.ToList(), rows, events, MistakeRules.StateOf(events));
        }).ToList();
        return (sources, entries, passages);
    }

    /// <summary>The same for questions that count as one, and another one after every edit that changes what is asked or right.</summary>
    private static string RevisionOf(QuizQuestion q, QuizPassageResponse? passage) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new object?[] { q.Type, q.Prompt, q.Options, q.Answers, q.AudioText, passage?.Title, passage?.Content })))[..32];

    private Guid UserId() => user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

    private DateTime Now() => clock.GetUtcNow().UtcDateTime;
}
