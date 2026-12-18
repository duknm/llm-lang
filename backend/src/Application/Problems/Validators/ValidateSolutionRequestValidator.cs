using System.Text;
using CodeForge.Application.Problems.Dtos;
using FluentValidation;

namespace CodeForge.Application.Problems.Validators;

public class ValidateSolutionRequestValidator : AbstractValidator<ValidateSolutionRequest>
{
    public ValidateSolutionRequestValidator()
    {
        RuleFor(x => x.Language).NotNull().IsInEnum().WithMessage("Ngôn ngữ lập trình không hợp lệ.");
        RuleFor(x => x.SourceCode).NotEmpty().WithMessage("Vui lòng nhập mã nguồn.")
            .Must(value => value is null || Encoding.UTF8.GetByteCount(value) <= 65536)
            .WithMessage("Mã nguồn tối đa 64 KB.");
    }
}
