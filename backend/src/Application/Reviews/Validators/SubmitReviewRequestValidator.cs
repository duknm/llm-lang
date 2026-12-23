// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Reviews.Dtos;
using Llm.Domain.Enums;

namespace Llm.Application.Reviews.Validators;

/// <summary>Value ranges of an FSRS-6 card (S_MIN, S_MAX and the maximum interval of ts-fsrs).</summary>
public class SubmitReviewRequestValidator : AbstractValidator<SubmitReviewRequest>
{
    public const int MaxIntervalDays = 36_500;

    public SubmitReviewRequestValidator()
    {
        RuleFor(x => x.Rating).IsInEnum().WithMessage("Mức đánh giá không hợp lệ.");
        RuleFor(x => x.State).IsInEnum().NotEqual(ReviewState.New).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.Stability).InclusiveBetween(0.001, 36_500).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.Difficulty).InclusiveBetween(1, 10).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.ScheduledDays).InclusiveBetween(0, MaxIntervalDays).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.LearningStep).InclusiveBetween(0, 10).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.Reps).GreaterThan(0).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.Lapses).GreaterThanOrEqualTo(0).WithMessage(ErrorMessages.ReviewStateInvalid);
        RuleFor(x => x.DueAt)
            .Must((x, dueAt) => dueAt >= x.ReviewedAt && dueAt - x.ReviewedAt <= TimeSpan.FromDays(MaxIntervalDays))
            .WithMessage(ErrorMessages.ReviewStateInvalid);
    }
}
