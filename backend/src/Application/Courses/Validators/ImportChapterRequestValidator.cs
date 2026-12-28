// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using FluentValidation;
using Llm.Application.Courses.Dtos;

namespace Llm.Application.Courses.Validators;

public class ImportChapterRequestValidator : AbstractValidator<ImportChapterRequest>
{
    /// <summary>For the fields that the editor sends and a file does not have.</summary>
    private static readonly Guid AnyId = Guid.NewGuid();

    public ImportChapterRequestValidator()
    {
        RuleFor(x => new UpsertChapterRequest(AnyId, x.Title!, 1)).SetValidator(new UpsertChapterRequestValidator());
        RuleFor(x => x.Lessons).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Chương cần có ít nhất một bài học.")
            .Must(lessons => lessons!.All(l => l is not null)).WithMessage("Bài học không hợp lệ.");
        RuleForEach(x => x.Lessons).SetValidator(new ImportLessonRequestValidator());
    }
}
