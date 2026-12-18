// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using FluentValidation;

namespace Llm.Application.Auth.Validators;

public class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage(ErrorMessages.EmailRequired);
        RuleFor(x => x.Password).NotEmpty().WithMessage(ErrorMessages.PasswordRequired);
    }
}
