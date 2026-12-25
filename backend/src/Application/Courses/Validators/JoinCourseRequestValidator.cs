// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file

using FluentValidation;
using Llm.Application.Courses.Dtos;

namespace Llm.Application.Courses.Validators;

/// <summary>Only what can never be a code. Anything else that is wrong gets the same 404 as an unknown code.</summary>
public class JoinCourseRequestValidator : AbstractValidator<JoinCourseRequest>
{
    public JoinCourseRequestValidator()
    {
        RuleFor(x => x.Code).NotEmpty().WithMessage("Vui lòng nhập mã mời.")
            .MaximumLength(100).WithMessage("Mã mời quá dài.");
    }
}
