// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Quizzes.Validators;

public class UpsertQuizRequestValidator : AbstractValidator<UpsertQuizRequest>
{
    public const int MaxQuestions = 100;

    public UpsertQuizRequestValidator()
    {
        RuleFor(x => x.PassPercent).InclusiveBetween(1, 100).WithMessage("Ngưỡng đạt phải từ 1 đến 100%.");
        RuleFor(x => x.Questions).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Quiz cần ít nhất một câu hỏi.")
            .Must(questions => questions.Count <= MaxQuestions).WithMessage($"Quiz tối đa {MaxQuestions} câu hỏi.")
            .Must(questions => questions.All(q => q is not null)).WithMessage("Câu hỏi không hợp lệ.")
            .Must(HaveDistinctIds).WithMessage("Một câu hỏi bị gửi lặp lại.");
        RuleForEach(x => x.Questions).SetValidator(new UpsertQuizQuestionRequestValidator());
    }

    private static bool HaveDistinctIds(IReadOnlyList<UpsertQuizQuestionRequest> questions)
    {
        var ids = questions.Where(q => q.Id.HasValue).Select(q => q.Id).ToList();
        return ids.Distinct().Count() == ids.Count;
    }
}
