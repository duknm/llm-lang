// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using FluentValidation;
using Llm.Application.Auth.Dtos;

namespace Llm.Application.Auth.Validators;

public class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
{
    public ResetPasswordRequestValidator() => RuleFor(x => x.Password).ValidPassword();
}
