// LỊCH SỬ THAY ĐỔI
// 2026-12-24: đổi tên NewCardsRequest; DueCardsQuery lọc theo khóa
// 2026-12-23: tạo file

using Llm.Application.Reviews.Dtos;
using Llm.Application.Reviews.Validators;
using Llm.Application.Vocabulary.Dtos;
using Llm.Application.Vocabulary.Validators;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.Reviews;

public class ReviewValidatorTests
{
    private static readonly DateTimeOffset ReviewedAt = new(2026, 12, 23, 3, 0, 0, TimeSpan.Zero);

    private static readonly SubmitReviewRequest Valid = new(
        ReviewRating.Good, ReviewedAt, ReviewState.Review, ReviewedAt.AddDays(2), 2.3, 2.1, 2, 0, 1, 0);

    public static TheoryData<string, SubmitReviewRequest> InvalidRequests => new()
    {
        { "rating 0 (Manual)", Valid with { Rating = 0 } },
        { "rating 5", Valid with { Rating = (ReviewRating)5 } },
        { "state New", Valid with { State = ReviewState.New } },
        { "unknown state", Valid with { State = (ReviewState)9 } },
        { "stability 0", Valid with { Stability = 0 } },
        { "stability NaN", Valid with { Stability = double.NaN } },
        { "stability infinite", Valid with { Stability = double.PositiveInfinity } },
        { "difficulty 0", Valid with { Difficulty = 0 } },
        { "difficulty 11", Valid with { Difficulty = 11 } },
        { "scheduled days negative", Valid with { ScheduledDays = -1 } },
        { "learning step negative", Valid with { LearningStep = -1 } },
        { "reps 0", Valid with { Reps = 0 } },
        { "lapses negative", Valid with { Lapses = -1 } },
        { "due before the review", Valid with { DueAt = ReviewedAt.AddSeconds(-1) } },
        { "due after 100 years", Valid with { DueAt = ReviewedAt.AddDays(36_501) } },
    };

    [Fact]
    public void SubmitReview_AcceptsAValidRequest() =>
        Assert.True(new SubmitReviewRequestValidator().Validate(Valid).IsValid);

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public void SubmitReview_RejectsValuesOutOfRange(string reason, SubmitReviewRequest request) =>
        Assert.False(new SubmitReviewRequestValidator().Validate(request).IsValid, reason);

    [Fact]
    public void DayBoundaries_AreRequired()
    {
        Assert.False(new NewCardsRequestValidator().Validate(new NewCardsRequest(null)).IsValid);
        Assert.False(new WordListQueryValidator().Validate(new WordListQuery(null)).IsValid);
        Assert.False(new DueCardsQueryValidator().Validate(new DueCardsQuery(null)).IsValid);
        Assert.False(new DueCardsQueryValidator().Validate(new DueCardsQuery(ReviewedAt, Limit: 101)).IsValid);
        Assert.True(new DueCardsQueryValidator().Validate(new DueCardsQuery(ReviewedAt)).IsValid);
    }
}
