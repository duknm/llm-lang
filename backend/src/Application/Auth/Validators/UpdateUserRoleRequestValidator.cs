// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Auth.Dtos;
using Llm.Domain.Enums;
using FluentValidation;

namespace Llm.Application.Auth.Validators;

public class UpdateUserRoleRequestValidator : AbstractValidator<UpdateUserRoleRequest>
{
    public UpdateUserRoleRequestValidator() =>
        RuleFor(x => x.Role).Must(role => role is UserRole.Learner or UserRole.Author)
            .WithMessage("Chỉ có thể cấp hoặc thu quyền Tác giả.");
}
