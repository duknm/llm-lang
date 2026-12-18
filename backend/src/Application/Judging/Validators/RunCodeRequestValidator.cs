using System.Text;
using CodeForge.Application.Judging.Dtos;
using FluentValidation;

namespace CodeForge.Application.Judging.Validators;

public class RunCodeRequestValidator : AbstractValidator<RunCodeRequest>
{
    public RunCodeRequestValidator()
    {
        RuleFor(x => x.Language).NotNull().IsInEnum().WithMessage("Ngôn ngữ lập trình không hợp lệ.");
        RuleFor(x => x.SourceCode).NotEmpty().WithMessage("Vui lòng nhập mã nguồn.")
            .Must(value => value is null || Encoding.UTF8.GetByteCount(value) <= 65536)
            .WithMessage("Mã nguồn tối đa 64 KB.");
        RuleFor(x => x.Input).Must(value => value is null || Encoding.UTF8.GetByteCount(value) <= 65536)
            .WithMessage("Dữ liệu chạy thử tối đa 64 KB.");
    }
}
