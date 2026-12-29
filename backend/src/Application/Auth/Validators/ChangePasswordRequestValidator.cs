// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using FluentValidation;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;

namespace Llm.Application.Auth.Validators;

public class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage(ErrorMessages.CurrentPasswordRequired);
        RuleFor(x => x.NewPassword).ValidPassword();
    }
}
