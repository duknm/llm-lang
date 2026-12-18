using CodeForge.Application.Comments.Dtos;
using FluentValidation;

namespace CodeForge.Application.Comments.Validators;

public class CreateCommentRequestValidator : AbstractValidator<CreateCommentRequest>
{
    /// <summary>Counted after trimming; also the column length of problem_comments.content.</summary>
    public const int MaxContentLength = 2000;

    public CreateCommentRequestValidator()
    {
        RuleFor(x => x.Content)
            .Must(content => !string.IsNullOrWhiteSpace(content))
            .WithMessage("Nội dung bình luận không được để trống.")
            .Must(content => content is null || content.Trim().Length <= MaxContentLength)
            .WithMessage($"Bình luận tối đa {MaxContentLength} ký tự.");
    }
}
