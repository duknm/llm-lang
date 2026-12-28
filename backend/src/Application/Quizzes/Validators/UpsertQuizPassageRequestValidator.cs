// LỊCH SỬ THAY ĐỔI
// 2026-12-28: chuyển IsStorable, Fits sang StorableText
// 2026-12-28: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;
using static Llm.Application.Common.StorableText;

namespace Llm.Application.Quizzes.Validators;

public class UpsertQuizPassageRequestValidator : AbstractValidator<UpsertQuizPassageRequest>
{
    public UpsertQuizPassageRequestValidator()
    {
        RuleFor(x => x.Title)
            .Must(v => Fits(v, 200)).WithMessage("Tiêu đề bài đọc tối đa 200 ký tự.")
            .Must(IsStorable).WithMessage("Tiêu đề bài đọc có ký tự không hợp lệ.");
        RuleFor(x => x.Content).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Vui lòng nhập nội dung bài đọc.")
            .Must(v => Fits(v, 10_000)).WithMessage("Nội dung bài đọc tối đa 10.000 ký tự.")
            .Must(IsStorable).WithMessage("Nội dung bài đọc có ký tự không hợp lệ.");
        RuleFor(x => x.Source)
            .Must(v => Fits(v, 300)).WithMessage("Nguồn của bài đọc tối đa 300 ký tự.")
            .Must(IsStorable).WithMessage("Nguồn của bài đọc có ký tự không hợp lệ.");
    }
}
