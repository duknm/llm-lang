// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using FluentValidation;
using Llm.Application.Assignments.Dtos;

namespace Llm.Application.Assignments.Validators;

public class SetDueRequestValidator : AbstractValidator<SetDueRequest>
{
    public SetDueRequestValidator() => RuleFor(x => x.DueAt).NotNull().WithMessage("Vui lòng chọn hạn nộp.");
}
