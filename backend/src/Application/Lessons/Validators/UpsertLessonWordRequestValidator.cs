// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes;

namespace Llm.Application.Lessons.Validators;

public class UpsertLessonWordRequestValidator : AbstractValidator<UpsertLessonWordRequest>
{
    public UpsertLessonWordRequestValidator()
    {
        RuleFor(x => x.Text).NotEmpty().WithMessage("Vui lòng nhập từ.");
        RuleFor(x => x.Text).Must(v => Fits(v, 200)).WithMessage("Từ tối đa 200 ký tự.");
        RuleFor(x => x.TextAlt).Must(v => Fits(v, 200)).WithMessage("Dạng chữ thứ hai tối đa 200 ký tự.");
        RuleFor(x => x.Reading).Must(v => Fits(v, 200)).WithMessage("Phiên âm tối đa 200 ký tự.");
        RuleFor(x => x.MeaningVi).NotEmpty().WithMessage("Vui lòng nhập nghĩa.");
        RuleFor(x => x.MeaningVi).Must(v => Fits(v, 300)).WithMessage("Nghĩa tối đa 300 ký tự.");
        RuleFor(x => x.Example).Must(v => Fits(v, 500)).WithMessage("Ví dụ tối đa 500 ký tự.");
        // PostgreSQL text cannot hold this character.
        RuleFor(x => x).Must(x => !new[] { x.Text, x.TextAlt, x.Reading, x.MeaningVi, x.Example }.Any(v => v?.Contains('\0') == true))
            .WithMessage("Có ký tự không hợp lệ.");
    }

    /// <summary>Measured as stored: composing a text can make it longer.</summary>
    private static bool Fits(string? value, int maxLength) => value is null || QuizGrading.Clean(value).Length <= maxLength;
}
