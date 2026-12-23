// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using System.Linq.Expressions;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Reviews.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Reviews;

/// <summary>
/// The caller's own flashcards. Every query filters by the caller, with no exception for Author or Admin.
/// ts-fsrs computes the schedule in the frontend; this service checks and stores it.
/// </summary>
public class ReviewService(IAppDbContext db, ICurrentUser currentUser, TimeProvider clock)
{
    public const int DailyNewCardLimit = 10;

    private static readonly Expression<Func<ReviewCard, ReviewCardResponse>> ToResponse = c => new ReviewCardResponse(
        c.Id, c.State, c.DueAt, c.LastReviewAt, c.Stability, c.Difficulty, c.ScheduledDays, c.LearningStep, c.Reps, c.Lapses,
        new ReviewWordResponse(
            c.WordId, c.Word.Language.Code, c.Word.Language.Direction, c.Word.Language.FontFamily,
            c.Word.Text, c.Word.TextAlt, c.Word.Reading, c.Word.MeaningVi, MeaningsOf(c.Word.Extra)));

    // Extra is one converted jsonb column: on PostgreSQL, c.Word.Extra.MeaningsEn inside a query silently gives null.
    // Passing the whole column to a method makes EF read it first.
    private static IReadOnlyList<string> MeaningsOf(WordExtra extra) => extra.MeaningsEn;

    /// <summary>
    /// Creates cards for the next words of the list, up to what is left of today's limit.
    /// Calling it again on the same day adds nothing once the limit is reached.
    /// </summary>
    public async Task<StartWordListResponse> StartWordListAsync(Guid wordListId, StartWordListRequest request, CancellationToken ct)
    {
        var userId = RequireUserId();
        var dayStart = LocalDay.CheckStart(request.DayStart, clock);
        if (!await db.WordLists.AnyAsync(l => l.Id == wordListId && l.Language.IsActive, ct))
            throw new NotFoundException(ErrorMessages.WordListNotFound);

        var createdToday = db.ReviewCards.Where(c => c.UserId == userId && c.CreatedAt >= dayStart);
        var newWords = db.WordListEntries
            .Where(e => e.WordListId == wordListId
                && !db.ReviewCards.Any(c => c.UserId == userId && c.WordId == e.WordId));

        var countBefore = await createdToday.CountAsync(ct);
        var wordIds = await newWords
            .OrderBy(e => e.OrderIndex)
            .Select(e => e.WordId)
            .Take(Math.Max(0, DailyNewCardLimit - countBefore))
            .ToListAsync(ct);

        var added = wordIds.Count;
        if (added > 0)
        {
            // EF inserts in Id order. Ids that grow with the word order make concurrent requests insert the same words
            // in the same order (random ids deadlock), and make new cards show up in the order of the list.
            var now = clock.GetUtcNow();
            db.ReviewCards.AddRange(wordIds.Select((wordId, index) => new ReviewCard
            {
                Id = Guid.CreateVersion7(now.AddMilliseconds(index)),
                UserId = userId,
                WordId = wordId,
                DueAt = now.UtcDateTime,
            }));
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // A concurrent request (double click) created the same cards first: unique (user_id, word_id).
                added = 0;
            }
        }

        return new StartWordListResponse(
            added, await createdToday.CountAsync(ct), DailyNewCardLimit, await newWords.CountAsync(ct));
    }

    /// <summary>Cards due before the end of the learner's day: cards in progress first, new cards last.</summary>
    public async Task<DueCardsResponse> GetDueAsync(DueCardsQuery query, CancellationToken ct)
    {
        var userId = RequireUserId();
        var dueBefore = LocalDay.CheckEnd(query.DueBefore, clock);

        var due = db.ReviewCards.AsNoTracking().Where(c => c.UserId == userId && c.DueAt < dueBefore);
        if (query.WordListId is { } wordListId)
            due = due.Where(c => db.WordListEntries.Any(e => e.WordListId == wordListId && e.WordId == c.WordId));

        var cards = await due
            .OrderBy(c => c.State == ReviewState.New).ThenBy(c => c.DueAt).ThenBy(c => c.Id)
            .Take(query.Limit)
            .Select(ToResponse)
            .ToListAsync(ct);
        return new DueCardsResponse(await due.CountAsync(ct), cards);
    }

    /// <summary>Stores the new card state and one log row. The state before the review comes from the database.</summary>
    public async Task<ReviewCardResponse> SubmitAsync(Guid cardId, SubmitReviewRequest request, CancellationToken ct)
    {
        var userId = RequireUserId();
        var card = await db.ReviewCards.FirstOrDefaultAsync(c => c.Id == cardId && c.UserId == userId, ct)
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
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(ErrorMessages.ReviewCardChanged);
        }

        return await db.ReviewCards.AsNoTracking().Where(c => c.Id == card.Id).Select(ToResponse).FirstAsync(ct);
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
