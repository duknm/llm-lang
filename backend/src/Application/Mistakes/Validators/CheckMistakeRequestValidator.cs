// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Mistakes.Dtos;
using Llm.Application.Quizzes.Validators;

namespace Llm.Application.Mistakes.Validators;

public class CheckMistakeRequestValidator : AbstractValidator<CheckMistakeRequest>
{
    public CheckMistakeRequestValidator()
    {
        RuleFor(x => x.Id).NotEmpty().WithMessage(ErrorMessages.MistakeAnswerIdInvalid);
        RuleFor(x => x.Answer).Cascade(CascadeMode.Stop)
            // A question that is skipped is not sent at all.
            .Must(v => !string.IsNullOrWhiteSpace(v)).WithMessage("Thiếu câu trả lời.")
            .Must(v => v!.Length <= UpsertQuizQuestionRequestValidator.MaxAnswerLength)
            .WithMessage($"Câu trả lời tối đa {UpsertQuizQuestionRequestValidator.MaxAnswerLength} ký tự.")
            .Must(StorableText.IsStorable).WithMessage("Câu trả lời không hợp lệ.");
        RuleFor(x => x.Revision).NotEmpty().WithMessage("Thiếu phiên bản của câu hỏi.");
    }
}
