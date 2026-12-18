using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Common;
using FluentValidation;

namespace CodeForge.Application.Auth.Validators;

public class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage(ErrorMessages.EmailRequired);
        RuleFor(x => x.Password).NotEmpty().WithMessage(ErrorMessages.PasswordRequired);
    }
}
