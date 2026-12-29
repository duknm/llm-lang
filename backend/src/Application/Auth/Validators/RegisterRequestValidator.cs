// LỊCH SỬ THAY ĐỔI
// 2026-12-29: luật mật khẩu chuyển sang PasswordRules
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using FluentValidation;

namespace Llm.Application.Auth.Validators;

public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage(ErrorMessages.EmailRequired)
            .MaximumLength(256).WithMessage(ErrorMessages.EmailInvalid)
            .EmailAddress().WithMessage(ErrorMessages.EmailInvalid);

        RuleFor(x => x.Password).ValidPassword();

        RuleFor(x => x.DisplayName)
            .MaximumLength(100).WithMessage(ErrorMessages.DisplayNameTooLong);
    }
}
