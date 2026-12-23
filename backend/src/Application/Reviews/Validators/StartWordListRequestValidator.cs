// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Reviews.Dtos;

namespace Llm.Application.Reviews.Validators;

public class StartWordListRequestValidator : AbstractValidator<StartWordListRequest>
{
    public StartWordListRequestValidator()
    {
        RuleFor(x => x.DayStart).NotNull().WithMessage(ErrorMessages.LocalDayRequired);
    }
}
