// LỊCH SỬ THAY ĐỔI
// 2026-12-30: đọc lại thẻ sau khi ôn qua VisibleCards, để khóa vừa mất ngôn ngữ trả 404
// 2026-12-30: ẩn thẻ của khóa không gắn ngôn ngữ
// 2026-12-26: thẻ trả thêm mã và font của dạng chữ thứ hai
// 2026-12-24: bài học bị xóa giữa chừng thì trả 404 khi xem hoặc thêm từ của bài
// 2026-12-24: thẻ của từ trong bài học: thêm, lọc theo khóa, ẩn khi mất quyền xem khóa; từ bị xóa lúc đang chấm trả 404
// 2026-12-23: tạo file

using System.Linq.Expressions;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Reviews.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Reviews;

/// <summary>
/// The caller's own flashcards. Every query that returns or changes cards starts from VisibleCards, which filters by the
/// caller, with no exception for Author or Admin.
/// ts-fsrs computes the schedule in the frontend; this service checks and stores it.
/// </summary>
public class ReviewService(IAppDbContext db, ICurrentUser currentUser, TimeProvider clock, LessonService lessons)
{
    public const int DailyNewCardLimit = 10;

    private static readonly Expression<Func<ReviewCard, ReviewCardResponse>> ToResponse = c => new ReviewCardResponse(
        c.Id, c.State, c.DueAt, c.LastReviewAt, c.Stability, c.Difficulty, c.ScheduledDays, c.LearningStep, c.Reps, c.Lapses,
        c.LessonWord == null ? null : c.LessonWord.Lesson.Chapter.CourseId,
        c.LessonWord == null ? null : c.LessonWord.Lesson.Chapter.Course.Title,
        c.LessonWord == null
            ? new ReviewWordResponse(
                c.Word!.Id, c.Word.Language.Code, c.Word.Language.Direction, c.Word.Language.FontFamily,
                c.Word.Language.TtsLocale, c.Word.Text, c.Word.TextAlt, c.Word.Language.TextAltLang,
                c.Word.Language.TextAltFontFamily, c.Word.Reading, c.Word.MeaningVi,
                MeaningsOf(c.Word.Extra), null)
            // Only cards of courses with a language get here (VisibleCards).
            : new ReviewWordResponse(
                c.LessonWord.Id, c.LessonWord.Lesson.Chapter.Course.Language!.Code,
                c.LessonWord.Lesson.Chapter.Course.Language!.Direction, c.LessonWord.Lesson.Chapter.Course.Language!.FontFamily,
                c.LessonWord.Lesson.Chapter.Course.Language!.TtsLocale, c.LessonWord.Text, c.LessonWord.TextAlt,
                c.LessonWord.Lesson.Chapter.Course.Language!.TextAltLang,
                c.LessonWord.Lesson.Chapter.Course.Language!.TextAltFontFamily,
                c.LessonWord.Reading, c.LessonWord.MeaningVi, Array.Empty<string>(), c.LessonWord.Example));

    // Extra is one converted jsonb column: on PostgreSQL, c.Word.Extra.MeaningsEn inside a query silently gives null.
    // Passing the whole column to a method makes EF read it first.
    private static IReadOnlyList<string> MeaningsOf(WordExtra extra) => extra.MeaningsEn;

    /// <summary>
    /// Creates cards for the next words of the list, up to what is left of today's limit.
    /// Calling it again on the same day adds nothing once the limit is reached.
    /// </summary>
    public async Task<StartWordListResponse> StartWordListAsync(Guid wordListId, NewCardsRequest request, CancellationToken ct)
    {
        var userId = RequireUserId();
        var dayStart = LocalDay.CheckStart(request.DayStart, clock);
        if (!await db.WordLists.AnyAsync(l => l.Id == wordListId && l.Language.IsActive, ct))
            throw new NotFoundException(ErrorMessages.WordListNotFound);

        var newWords = db.WordListEntries
            .Where(e => e.WordListId == wordListId
                && !db.ReviewCards.Any(c => c.UserId == userId && c.WordId == e.WordId));
        var added = await AddNewCardsAsync(
            userId, dayStart, newWords.OrderBy(e => e.OrderIndex).Select(e => e.WordId),
            wordId => new ReviewCard { WordId = wordId }, ct);

        return new StartWordListResponse(
            added, await CountNewCardsAsync(userId, dayStart, ct), DailyNewCardLimit, await newWords.CountAsync(ct));
    }

    /// <summary>Like StartWordListAsync, for the words the author listed for a lesson the caller may open.</summary>
    public async Task<LessonReviewResponse> StartLessonAsync(Guid lessonId, NewCardsRequest request, CancellationToken ct)
    {
        var userId = (await lessons.RequireAccessAsync(lessonId, ct)).UserId;
        var dayStart = LocalDay.CheckStart(request.DayStart, clock);
        var hasLanguage = await db.Lessons.Where(l => l.Id == lessonId).Select(l => (bool?)(l.Chapter.Course.LanguageId != null))
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
        if (!hasLanguage)
            throw new ConflictException(ErrorMessages.LessonWordsNeedLanguage);

        var added = await AddNewCardsAsync(
            userId, dayStart,
            db.LessonWords
                .Where(w => w.LessonId == lessonId && !db.ReviewCards.Any(c => c.UserId == userId && c.LessonWordId == w.Id))
                .OrderBy(w => w.OrderIndex).Select(w => w.Id),
            wordId => new ReviewCard { LessonWordId = wordId }, ct);
        return await GetLessonStatusAsync(userId, lessonId, dayStart, added, ct);
    }

    public async Task<LessonReviewResponse> GetLessonAsync(Guid lessonId, NewCardsRequest request, CancellationToken ct)
    {
        var userId = (await lessons.RequireAccessAsync(lessonId, ct)).UserId;
        return await GetLessonStatusAsync(userId, lessonId, LocalDay.CheckStart(request.DayStart, clock), 0, ct);
    }

    private async Task<LessonReviewResponse> GetLessonStatusAsync(
        Guid userId, Guid lessonId, DateTime dayStart, int added, CancellationToken ct) => new(
        added,
        await db.ReviewCards.CountAsync(c => c.UserId == userId && c.LessonWord!.LessonId == lessonId, ct),
        // The lesson may have been deleted since the access check.
        await db.Lessons.Where(l => l.Id == lessonId).Select(l => (int?)l.Words.Count).SingleOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.LessonNotFound),
        await CountNewCardsAsync(userId, dayStart, ct),
        DailyNewCardLimit);

    /// <summary>Counts every source: the limit is per learner.</summary>
    private Task<int> CountNewCardsAsync(Guid userId, DateTime dayStart, CancellationToken ct) =>
        db.ReviewCards.CountAsync(c => c.UserId == userId && c.CreatedAt >= dayStart, ct);

    /// <summary>Creates cards for the first of these words, up to what is left of today's limit. Returns how many.</summary>
    private async Task<int> AddNewCardsAsync(
        Guid userId, DateTime dayStart, IQueryable<Guid> newWordIds, Func<Guid, ReviewCard> createCard, CancellationToken ct)
    {
        for (var isRetry = false; ; isRetry = true)
        {
            var room = Math.Max(0, DailyNewCardLimit - await CountNewCardsAsync(userId, dayStart, ct));
            var wordIds = await newWordIds.Take(room).ToListAsync(ct);
            if (wordIds.Count == 0)
                return 0;

            // EF inserts in Id order. Ids that grow with the word order make concurrent requests insert the same words
            // in the same order (random ids deadlock), and make new cards show up in the order of the list.
            var now = clock.GetUtcNow();
            var cards = wordIds.Select((wordId, index) =>
            {
                var card = createCard(wordId);
                card.Id = Guid.CreateVersion7(now.AddMilliseconds(index));
                card.UserId = userId;
                card.DueAt = now.UtcDateTime;
                return card;
            }).ToList();
            db.ReviewCards.AddRange(cards);
            try
            {
                await db.SaveRetryingDeadlockAsync(ct);
                return cards.Count;
            }
            // A concurrent request (double click) created the same cards first: unique (user_id, word). Or the author
            // just deleted one of the words. Look again, once, at what is left to add.
            catch (DbUpdateException)
            {
                db.ReviewCards.RemoveRange(cards); // Never saved, so this only makes EF forget them.
                if (isRetry)
                    return 0;
            }
        }
    }

    /// <summary>Cards due before the end of the learner's day: cards in progress first, new cards last.</summary>
    public async Task<DueCardsResponse> GetDueAsync(DueCardsQuery query, CancellationToken ct)
    {
        var userId = RequireUserId();
        var dueBefore = LocalDay.CheckEnd(query.DueBefore, clock);

        var due = VisibleCards(userId).AsNoTracking().Where(c => c.DueAt < dueBefore);
        if (query.WordListId is { } wordListId)
            due = due.Where(c => db.WordListEntries.Any(e => e.WordListId == wordListId && e.WordId == c.WordId));
        if (query.CourseId is { } courseId)
            due = due.Where(c => c.LessonWord!.Lesson.Chapter.CourseId == courseId);

        var cards = await due
            .OrderBy(c => c.State == ReviewState.New).ThenBy(c => c.DueAt).ThenBy(c => c.Id)
            .Take(query.Limit)
            .Select(ToResponse)
            .ToListAsync(ct);
        return new DueCardsResponse(await due.CountAsync(ct), cards);
    }

    /// <summary>The courses whose words the caller reviews, without those they may no longer open.</summary>
    public async Task<IReadOnlyList<ReviewCourseItem>> GetCoursesAsync(WordListQuery query, CancellationToken ct)
    {
        var userId = RequireUserId();
        var dueBefore = LocalDay.CheckEnd(query.DueBefore, clock);

        return await VisibleCards(userId).AsNoTracking()
            .Where(c => c.LessonWordId != null)
            .Select(c => new { c.DueAt, c.LessonWord!.Lesson.Chapter.Course })
            .GroupBy(c => new { c.Course.Id, c.Course.Title, LanguageName = c.Course.Language!.Name })
            .OrderBy(g => g.Key.Title).ThenBy(g => g.Key.Id)
            .Select(g => new ReviewCourseItem(
                g.Key.Id, g.Key.Title, g.Key.LanguageName, g.Count(), g.Count(c => c.DueAt < dueBefore)))
            .ToListAsync(ct);
    }

    /// <summary>
    /// The caller's cards that they may see now. Cards of lesson words are hidden, not deleted, while the course cannot be
    /// opened: the same rule as LessonService.RequireAccessAsync, except that a lesson locked again keeps its cards. Also
    /// while the course has no language, whoever asks: cards are only added to a course that has one, and it is kept once
    /// there are words, but both may be saved at the same moment.
    /// </summary>
    private IQueryable<ReviewCard> VisibleCards(Guid userId)
    {
        var isAdmin = currentUser.IsAdmin;
        var isAuthor = currentUser.Role == UserRole.Author;
        return db.ReviewCards.Where(c => c.UserId == userId
            && (c.LessonWordId == null
                || (c.LessonWord!.Lesson.Chapter.Course.LanguageId != null
                    && (isAdmin
                        || (isAuthor && c.LessonWord.Lesson.Chapter.Course.OwnerId == userId)
                        || (c.LessonWord.Lesson.Chapter.Course.Status == CourseStatus.Published
                            && db.Enrollments.Any(e => e.UserId == userId && e.CourseId == c.LessonWord.Lesson.Chapter.CourseId))))));
    }

    /// <summary>Stores the new card state and one log row. The state before the review comes from the database.</summary>
    public async Task<ReviewCardResponse> SubmitAsync(Guid cardId, SubmitReviewRequest request, CancellationToken ct)
    {
        var userId = RequireUserId();
        var card = await VisibleCards(userId).FirstOrDefaultAsync(c => c.Id == cardId, ct)
            ?? throw new NotFoundException(ErrorMessages.ReviewCardNotFound);

        // Another tab or a resent request already reviewed this card.
        if (request.Reps != card.Reps + 1)
            throw new ConflictException(ErrorMessages.ReviewCardChanged);

        CheckReviewTime(card, request.ReviewedAt);
        if (request.Lapses != card.Lapses && request.Lapses != card.Lapses + 1)
            throw new BadRequestException(ErrorMessages.ReviewStateInvalid);

        db.ReviewLogs.Add(new ReviewLog
        {
            ReviewCardId = card.Id,
            Rating = request.Rating,
            ReviewedAt = request.ReviewedAt.UtcDateTime,
            StateBefore = card.State,
            DueAtBefore = card.DueAt,
            LastReviewAtBefore = card.LastReviewAt,
            StabilityBefore = card.Stability,
            DifficultyBefore = card.Difficulty,
            ScheduledDaysBefore = card.ScheduledDays,
            LearningStepBefore = card.LearningStep,
            StateAfter = request.State,
            DueAtAfter = request.DueAt.UtcDateTime,
            StabilityAfter = request.Stability,
            DifficultyAfter = request.Difficulty,
            ScheduledDaysAfter = request.ScheduledDays,
            LearningStepAfter = request.LearningStep,
        });

        card.State = request.State;
        card.DueAt = request.DueAt.UtcDateTime;
        card.LastReviewAt = request.ReviewedAt.UtcDateTime;
        card.Stability = request.Stability;
        card.Difficulty = request.Difficulty;
        card.ScheduledDays = request.ScheduledDays;
        card.LearningStep = request.LearningStep;
        card.Reps = request.Reps;
        card.Lapses = request.Lapses;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException error)
        {
            // The author may delete the word, and the card with it, at any moment.
            if (!await db.ReviewCards.AnyAsync(c => c.Id == cardId, ct))
                throw new NotFoundException(ErrorMessages.ReviewCardNotFound);
            if (error is DbUpdateConcurrencyException)
                throw new ConflictException(ErrorMessages.ReviewCardChanged);
            throw;
        }

        // Read again as when it was opened: the course may have lost its language since, and ToResponse needs one.
        return await VisibleCards(userId).AsNoTracking().Where(c => c.Id == cardId).Select(ToResponse).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException(ErrorMessages.ReviewCardNotFound);
    }

    private void CheckReviewTime(ReviewCard card, DateTimeOffset reviewedAt)
    {
        if (reviewedAt > clock.GetUtcNow() + LocalDay.ClockSkew)
            throw new BadRequestException(ErrorMessages.ReviewInFuture);

        // A new card only needs a plausible time: a slow client clock may be behind the server's CreatedAt.
        var earliest = card.LastReviewAt ?? card.CreatedAt - LocalDay.MaxLength;
        if (reviewedAt.UtcDateTime < earliest)
            throw new BadRequestException(ErrorMessages.ReviewTooEarly);
    }

    private Guid RequireUserId() =>
        currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
}
