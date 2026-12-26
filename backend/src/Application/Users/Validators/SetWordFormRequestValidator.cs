// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Users.Dtos;
using Llm.Domain.Enums;

namespace Llm.Application.Users.Validators;

public class SetWordFormRequestValidator : AbstractValidator<SetWordFormRequest>
{
    public SetWordFormRequestValidator() =>
        RuleFor(x => x.Form).Must(form => Enum.GetNames<WordForm>().Contains(form))
            .WithMessage(ErrorMessages.WordFormInvalid);
}
