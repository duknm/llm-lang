// LỊCH SỬ THAY ĐỔI
// 2026-12-24: đổi tên NewCardsRequest; ReviewService nhận LessonService; thêm ca thẻ bị xóa lúc đang chấm
// 2026-12-23: tạo file

using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Reviews;
using Llm.Application.Reviews.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Application.Vocabulary;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Reviews;

public class ReviewServiceTests
{
    // 23 December 10:00 in Vietnam (UTC+7): the local day is 22 December 17:00Z to 23 December 17:00Z.
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 3, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset DayStart = new(2026, 12, 22, 17, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset DayEnd = DayStart.AddDays(1);

    private readonly FixedClock _clock = new(Now);

    /// <summary>One language and one list of 25 words, "w01" to "w25".</summary>
    private async Task<(AppDbContext Db, Guid ListId)> CreateDbAsync()
    {
        var db = new AppDbContext(
            new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, _clock);
        var language = new Language { Code = "zh", Name = "Tiếng Trung" };
        var list = new WordList { Code = "test", Name = "Bộ thử", Language = language };
        for (var i = 1; i <= 25; i++)
        {
            var word = new Word { Language = language, Text = $"w{i:00}", Extra = new WordExtra { MeaningsEn = [$"m{i}"] } };
            list.Entries.Add(new WordListEntry { Word = word, OrderIndex = i });
        }
        db.WordLists.Add(list);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return (db, list.Id);
    }

    private ReviewService Service(AppDbContext db, FakeCurrentUser user) => new(db, user, _clock, new LessonService(db, user));

    private Task<StartWordListResponse> StartAsync(AppDbContext db, Guid listId, FakeCurrentUser user, DateTimeOffset? dayStart = null) =>
        Service(db, user).StartWordListAsync(listId, new NewCardsRequest(dayStart ?? DayStart), CancellationToken.None);

    private Task<DueCardsResponse> DueAsync(AppDbContext db, FakeCurrentUser user, DateTimeOffset? dueBefore = null) =>
        Service(db, user).GetDueAsync(new DueCardsQuery(dueBefore ?? DayEnd), CancellationToken.None);

    /// <summary>"Good" on a new card, as FSRS-6 answers it.</summary>
    private static SubmitReviewRequest Good(DateTimeOffset reviewedAt) => new(
        ReviewRating.Good, reviewedAt, ReviewState.Learning, reviewedAt.AddMinutes(10),
        Stability: 2.3065, Difficulty: 2.11810397, ScheduledDays: 0, LearningStep: 1, Reps: 1, Lapses: 0);

    private async Task<(AppDbContext Db, Guid CardId)> CreateDbWithLearnerCardAsync()
    {
        var (db, listId) = await CreateDbAsync();
        await StartAsync(db, listId, FakeCurrentUser.Learner);
        db.ChangeTracker.Clear();
        return (db, (await DueAsync(db, FakeCurrentUser.Learner)).Cards[0].Id);
    }

    [Fact]
    public async Task Start_AddsTheFirstTenWords_AndNoMoreOnTheSameDay()
    {
        var (db, listId) = await CreateDbAsync();

        var first = await StartAsync(db, listId, FakeCurrentUser.Learner);
        var second = await StartAsync(db, listId, FakeCurrentUser.Learner);

        Assert.Equal(new StartWordListResponse(10, 10, 10, 15), first);
        Assert.Equal(new StartWordListResponse(0, 10, 10, 15), second);
        var due = await DueAsync(db, FakeCurrentUser.Learner);
        Assert.Equal(10, due.Total);
        Assert.All(due.Cards, c => Assert.Equal([$"m{int.Parse(c.Word.Text[1..])}"], c.Word.MeaningsEn));
        Assert.Equal(Enumerable.Range(1, 10).Select(i => $"w{i:00}"), due.Cards.Select(c => c.Word.Text));
    }

    [Fact]
    public async Task Start_CountsTheDayFromTheClientDayStart_NotFromUtcMidnight()
    {
        var (db, listId) = await CreateDbAsync();
        await StartAsync(db, listId, FakeCurrentUser.Learner);

        // 23:30 local time: still the same local day although the limit was used 13 hours ago.
        _clock.Now = DayEnd.AddMinutes(-30);
        Assert.Equal(0, (await StartAsync(db, listId, FakeCurrentUser.Learner)).AddedCount);

        // 00:30 local time is a new local day, while it is still 23 December in UTC.
        _clock.Now = DayEnd.AddMinutes(30);
        Assert.Equal(10, (await StartAsync(db, listId, FakeCurrentUser.Learner, DayEnd)).AddedCount);

        _clock.Now = DayEnd.AddDays(1);
        Assert.Equal(new StartWordListResponse(5, 5, 10, 0), await StartAsync(db, listId, FakeCurrentUser.Learner, _clock.Now));
    }

    [Fact]
    public async Task Start_GivesEachLearnerTheirOwnLimit()
    {
        var (db, listId) = await CreateDbAsync();

        await StartAsync(db, listId, FakeCurrentUser.Learner);

        Assert.Equal(10, (await StartAsync(db, listId, FakeCurrentUser.Author)).AddedCount);
    }

    [Theory]
    [InlineData(-26)]
    [InlineData(1)]
    public async Task Start_RejectsADayStartOutsideToday(int hoursFromNow)
    {
        var (db, listId) = await CreateDbAsync();

        await Assert.ThrowsAsync<BadRequestException>(
            () => StartAsync(db, listId, FakeCurrentUser.Learner, Now.AddHours(hoursFromNow)));
        Assert.Empty(await db.ReviewCards.ToListAsync());
    }

    [Fact]
    public async Task Start_UnknownList_IsNotFound()
    {
        var (db, _) = await CreateDbAsync();

        await Assert.ThrowsAsync<NotFoundException>(() => StartAsync(db, Guid.NewGuid(), FakeCurrentUser.Learner));
    }

    [Fact]
    public async Task Due_NeverReturnsCardsOfSomeoneElse_NotEvenToAuthorOrAdmin()
    {
        var (db, listId) = await CreateDbAsync();
        await StartAsync(db, listId, FakeCurrentUser.Learner);

        foreach (var other in new[] { FakeCurrentUser.Author, FakeCurrentUser.Admin })
        {
            var due = await DueAsync(db, other);
            Assert.Equal(0, due.Total);
            Assert.Empty(due.Cards);

            var list = Assert.Single(await new VocabularyService(db, other, _clock)
                .GetWordListsAsync(new WordListQuery(DayEnd), CancellationToken.None));
            Assert.Equal((25, 0, 0), (list.WordCount, list.StartedCount, list.DueCount));
        }

        var own = Assert.Single(await new VocabularyService(db, FakeCurrentUser.Learner, _clock)
            .GetWordListsAsync(new WordListQuery(DayEnd), CancellationToken.None));
        Assert.Equal((25, 10, 10), (own.WordCount, own.StartedCount, own.DueCount));
    }

    [Fact]
    public async Task Due_UsesTheClientMoment_AndPutsNewCardsLast()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();
        await Service(db, FakeCurrentUser.Learner).SubmitAsync(cardId, Good(Now) with { DueAt = DayEnd.AddMinutes(-1) }, CancellationToken.None);

        var today = await DueAsync(db, FakeCurrentUser.Learner);
        Assert.Equal(10, today.Total);
        Assert.Equal(cardId, today.Cards[0].Id);

        var earlier = await DueAsync(db, FakeCurrentUser.Learner, DayEnd.AddHours(-1));
        Assert.Equal(9, earlier.Total);
        Assert.DoesNotContain(earlier.Cards, c => c.Id == cardId);

        await Assert.ThrowsAsync<BadRequestException>(() => DueAsync(db, FakeCurrentUser.Learner, Now.AddHours(26)));
    }

    [Fact]
    public async Task Submit_UpdatesTheCard_AndLogsTheStateBeforeAndAfter()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();
        var service = Service(db, FakeCurrentUser.Learner);
        await service.SubmitAsync(cardId, Good(Now), CancellationToken.None);
        _clock.Now = Now.AddMinutes(10);

        var second = new SubmitReviewRequest(
            ReviewRating.Easy, _clock.Now, ReviewState.Review, _clock.Now.AddDays(4), 4.5, 1.5, 4, 0, 2, 0);
        var card = await service.SubmitAsync(cardId, second, CancellationToken.None);

        Assert.Equal((ReviewState.Review, 2, 4.5), (card.State, card.Reps, card.Stability));
        Assert.Equal(_clock.Now.AddDays(4).UtcDateTime, card.DueAt);
        Assert.Equal(_clock.Now.UtcDateTime, card.LastReviewAt);

        var logs = await db.ReviewLogs.OrderBy(l => l.ReviewedAt).ToListAsync();
        Assert.Equal([ReviewRating.Good, ReviewRating.Easy], logs.Select(l => l.Rating));
        Assert.Equal((ReviewState.New, 0d, null), (logs[0].StateBefore, logs[0].StabilityBefore, logs[0].LastReviewAtBefore));
        Assert.Equal((ReviewState.Learning, 2.3065, 1), (logs[1].StateBefore, logs[1].StabilityBefore, logs[1].LearningStepBefore));
        Assert.Equal(Now.UtcDateTime, logs[1].LastReviewAtBefore);
        Assert.Equal(Now.AddMinutes(10).UtcDateTime, logs[1].DueAtBefore);
        Assert.Equal((ReviewState.Review, 4.5), (logs[1].StateAfter, logs[1].StabilityAfter));
    }

    [Fact]
    public async Task Submit_CardOfSomeoneElse_IsNotFound_EvenForAdmin()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();

        foreach (var other in new[] { FakeCurrentUser.Author, FakeCurrentUser.Admin })
        {
            await Assert.ThrowsAsync<NotFoundException>(
                () => Service(db, other).SubmitAsync(cardId, Good(Now), CancellationToken.None));
        }

        Assert.Empty(await db.ReviewLogs.ToListAsync());
        Assert.Equal(0, (await db.ReviewCards.SingleAsync(c => c.Id == cardId)).Reps);
    }

    [Fact]
    public async Task Submit_SameReviewTwice_IsAConflict()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();
        var service = Service(db, FakeCurrentUser.Learner);
        await service.SubmitAsync(cardId, Good(Now), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() => service.SubmitAsync(cardId, Good(Now), CancellationToken.None));

        Assert.Single(await db.ReviewLogs.ToListAsync());
    }

    [Fact]
    public async Task Submit_RejectsAReviewInTheFuture_ButAllowsASmallClockDifference()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();
        var service = Service(db, FakeCurrentUser.Learner);

        await Assert.ThrowsAsync<BadRequestException>(
            () => service.SubmitAsync(cardId, Good(Now.AddMinutes(2)), CancellationToken.None));
        Assert.Empty(await db.ReviewLogs.ToListAsync());

        await service.SubmitAsync(cardId, Good(Now.AddSeconds(30)), CancellationToken.None);
        Assert.Single(await db.ReviewLogs.ToListAsync());
    }

    [Fact]
    public async Task Submit_RejectsAReviewBeforeThePreviousOne_AndAJumpInLapses()
    {
        var (db, cardId) = await CreateDbWithLearnerCardAsync();
        var service = Service(db, FakeCurrentUser.Learner);

        await Assert.ThrowsAsync<BadRequestException>(
            () => service.SubmitAsync(cardId, Good(Now.AddDays(-3)), CancellationToken.None));
        await Assert.ThrowsAsync<BadRequestException>(
            () => service.SubmitAsync(cardId, Good(Now) with { Lapses = 5 }, CancellationToken.None));

        await service.SubmitAsync(cardId, Good(Now), CancellationToken.None);
        await Assert.ThrowsAsync<BadRequestException>(
            () => service.SubmitAsync(cardId, Good(Now.AddMinutes(-1)) with { Reps = 2 }, CancellationToken.None));
    }
}
