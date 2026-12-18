using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Common;
using FluentValidation;

namespace CodeForge.Application.Auth.Validators;

public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage(ErrorMessages.EmailRequired)
            .MaximumLength(256).WithMessage(ErrorMessages.EmailInvalid)
            .EmailAddress().WithMessage(ErrorMessages.EmailInvalid);

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage(ErrorMessages.PasswordRequired)
            .MinimumLength(6).WithMessage(ErrorMessages.PasswordTooShort)
            .MaximumLength(100).WithMessage(ErrorMessages.PasswordTooLong);

        RuleFor(x => x.DisplayName)
            .MaximumLength(100).WithMessage(ErrorMessages.DisplayNameTooLong);
    }
}
