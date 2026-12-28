// LỊCH SỬ THAY ĐỔI
// 2026-12-28: chặn ký tự \0
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Courses.Dtos;
using FluentValidation;
using static Llm.Application.Common.StorableText;

namespace Llm.Application.Courses.Validators;

public class UpsertChapterRequestValidator : AbstractValidator<UpsertChapterRequest>
{
    public UpsertChapterRequestValidator()
    {
        RuleFor(x => x.CourseId).NotEmpty().WithMessage("Vui lòng chọn khóa học.");
        RuleFor(x => x.Title).NotEmpty().WithMessage("Vui lòng nhập tên chương.")
            .MaximumLength(200).WithMessage("Tên chương tối đa 200 ký tự.")
            .Must(IsStorable).WithMessage("Tên chương có ký tự không hợp lệ.");
        RuleFor(x => x.OrderIndex).GreaterThan(0).WithMessage("Thứ tự chương phải là số nguyên dương.");
    }
}
