// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using System.Text;
using Llm.Application.Lessons.Dtos;
using FluentValidation;

namespace Llm.Application.Lessons.Validators;

public class UpsertLessonRequestValidator : AbstractValidator<UpsertLessonRequest>
{
    public UpsertLessonRequestValidator()
    {
        RuleFor(x => x.ChapterId).NotEmpty().WithMessage("Vui lòng chọn chương.");
        RuleFor(x => x.Title).NotEmpty().WithMessage("Vui lòng nhập tên bài học.")
            .MaximumLength(200).WithMessage("Tên bài học tối đa 200 ký tự.");
        RuleFor(x => x.ContentMarkdown)
            .Must(value => value is null || Encoding.UTF8.GetByteCount(value) <= 200 * 1024)
            .WithMessage("Nội dung bài học tối đa 200 KB.");
        RuleFor(x => x.VideoUrl).MaximumLength(500).WithMessage("Đường dẫn video tối đa 500 ký tự.");
        RuleFor(x => x.OrderIndex).GreaterThan(0).WithMessage("Thứ tự bài học phải là số nguyên dương.");
    }
}
