using System.Text;
using CodeForge.Application.Submissions.Dtos;
using FluentValidation;

namespace CodeForge.Application.Submissions.Validators;

public class CreateSubmissionRequestValidator : AbstractValidator<CreateSubmissionRequest>
{
    public CreateSubmissionRequestValidator()
    {
        RuleFor(x => x.ProblemId).NotEmpty().WithMessage("Vui lòng chọn bài tập.");
        RuleFor(x => x.Language).NotNull().IsInEnum().WithMessage("Ngôn ngữ lập trình không hợp lệ.");
        RuleFor(x => x.SourceCode).NotEmpty().WithMessage("Vui lòng nhập mã nguồn.")
            .Must(value => value is null || Encoding.UTF8.GetByteCount(value) <= 65536)
            .WithMessage("Mã nguồn tối đa 64 KB.");
    }
}
