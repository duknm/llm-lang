using CodeForge.Application.Auth.Dtos;
using CodeForge.Domain.Enums;
using FluentValidation;

namespace CodeForge.Application.Auth.Validators;

public class UpdateUserRoleRequestValidator : AbstractValidator<UpdateUserRoleRequest>
{
    public UpdateUserRoleRequestValidator() =>
        RuleFor(x => x.Role).Must(role => role is UserRole.Learner or UserRole.Author)
            .WithMessage("Chỉ có thể cấp hoặc thu quyền Tác giả.");
}
