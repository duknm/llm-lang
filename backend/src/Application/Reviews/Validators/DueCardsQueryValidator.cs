// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Reviews.Dtos;

namespace Llm.Application.Reviews.Validators;

public class DueCardsQueryValidator : AbstractValidator<DueCardsQuery>
{
    public DueCardsQueryValidator()
    {
        RuleFor(x => x.DueBefore).NotNull().WithMessage(ErrorMessages.LocalDayRequired);
        RuleFor(x => x.Limit).InclusiveBetween(1, 100).WithMessage("Số thẻ mỗi lần tải phải từ 1 đến 100.");
    }
}
