// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, luật mật khẩu dùng chung (chuyển từ RegisterRequestValidator)

using FluentValidation;
using Llm.Application.Common;

namespace Llm.Application.Auth.Validators;

public static class PasswordRules
{
    /// <summary>What every new password must be, whoever chooses it.</summary>
    public static IRuleBuilderOptions<T, string?> ValidPassword<T>(this IRuleBuilder<T, string?> rule) => rule
        .NotEmpty().WithMessage(ErrorMessages.PasswordRequired)
        .MinimumLength(6).WithMessage(ErrorMessages.PasswordTooShort)
        .MaximumLength(100).WithMessage(ErrorMessages.PasswordTooLong);
}
