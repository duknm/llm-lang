// LỊCH SỬ THAY ĐỔI
// 2026-12-23: kiểm tra WordText
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;
using Llm.Domain.Enums;

namespace Llm.Application.Quizzes.Validators;

public class UpsertQuizQuestionRequestValidator : AbstractValidator<UpsertQuizQuestionRequest>
{
    public const int MaxAnswerLength = 300;

    public UpsertQuizQuestionRequestValidator()
    {
        RuleFor(x => x.Type).NotNull().WithMessage("Vui lòng chọn loại câu hỏi.")
            .IsInEnum().WithMessage("Loại câu hỏi không hợp lệ.");
        RuleFor(x => x.Prompt).NotEmpty().WithMessage("Vui lòng nhập câu hỏi.")
            .MaximumLength(1000).WithMessage("Câu hỏi tối đa 1000 ký tự.");
        RuleFor(x => x.AudioText).MaximumLength(500).WithMessage("Chữ để đọc thành tiếng tối đa 500 ký tự.");
        RuleFor(x => x.Explanation).MaximumLength(2000).WithMessage("Giải thích tối đa 2000 ký tự.");
        // Measured as stored: composing a text can make it longer. PostgreSQL text cannot hold \0.
        RuleFor(x => x.WordText).Must(v => v is null || QuizGrading.Clean(v).Length <= 200)
            .WithMessage("Từ được kiểm tra tối đa 200 ký tự.")
            .Must(v => v?.Contains('\0') != true).WithMessage("Từ được kiểm tra có ký tự không hợp lệ.");

        When(x => x.Type == QuizQuestionType.SingleChoice, () =>
        {
            RuleFor(x => x.Options).Cascade(CascadeMode.Stop)
                .Must(options => options is { Count: >= 2 and <= 6 }).WithMessage("Câu chọn đáp án cần 2 đến 6 lựa chọn.")
                .Must(AreFilledIn).WithMessage($"Mỗi lựa chọn cần có chữ, tối đa {MaxAnswerLength} ký tự.")
                .Must(options => options!.Select(QuizGrading.Clean).Distinct(StringComparer.Ordinal).Count() == options!.Count)
                .WithMessage("Các lựa chọn phải khác nhau.");
            RuleFor(x => x.Answers).Cascade(CascadeMode.Stop)
                .Must(answers => answers is [not null]).WithMessage("Câu chọn đáp án cần đúng một đáp án.")
                .Must((question, answers) => question.Options is { } options
                    && options.Any(o => o is not null && QuizGrading.Clean(o) == QuizGrading.Clean(answers![0])))
                .WithMessage("Đáp án phải là một trong các lựa chọn.");
        });

        When(x => x.Type == QuizQuestionType.TypedAnswer, () =>
        {
            RuleFor(x => x.Options).Must(options => options is null or { Count: 0 })
                .WithMessage("Câu gõ đáp án không có lựa chọn.");
            RuleFor(x => x.Answers).Cascade(CascadeMode.Stop)
                .Must(answers => answers is { Count: >= 1 and <= 10 }).WithMessage("Câu gõ đáp án cần 1 đến 10 đáp án.")
                .Must(AreFilledIn).WithMessage($"Mỗi đáp án cần có chữ, tối đa {MaxAnswerLength} ký tự.");
        });
    }

    private static bool AreFilledIn(IReadOnlyList<string>? values) =>
        values!.All(v => !string.IsNullOrWhiteSpace(v) && v.Length <= MaxAnswerLength);
}
