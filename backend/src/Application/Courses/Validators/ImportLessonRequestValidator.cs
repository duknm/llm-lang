// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using FluentValidation;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Lessons.Validators;
using Llm.Application.Quizzes.Validators;

namespace Llm.Application.Courses.Validators;

/// <summary>Only the rules of the three editors, applied to the parts of the lesson.</summary>
public class ImportLessonRequestValidator : AbstractValidator<ImportLessonRequest>
{
    /// <summary>For the fields that the editor sends and a file does not have.</summary>
    private static readonly Guid AnyId = Guid.NewGuid();

    public ImportLessonRequestValidator()
    {
        RuleFor(x => new UpsertLessonRequest(AnyId, x.Title!, x.ContentMarkdown, x.VideoUrl, 1))
            .SetValidator(new UpsertLessonRequestValidator());
        RuleFor(x => new UpsertLessonWordsRequest(0, x.Words!))
            .SetValidator(new UpsertLessonWordsRequestValidator()).When(x => x.Words is not null);
        RuleFor(x => x.Quiz!).SetValidator(new UpsertQuizRequestValidator()).When(x => x.Quiz is not null);
    }
}
