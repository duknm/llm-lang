// LỊCH SỬ THAY ĐỔI
// 2026-12-28: quá giới hạn thì không kiểm tra từng câu, từng bài đọc
// 2026-12-28: danh sách bài đọc đã sai thì không kiểm tra câu của từng bài
// 2026-12-28: kiểm tra bài đọc và giới hạn thời gian
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Quizzes.Validators;

public class UpsertQuizRequestValidator : AbstractValidator<UpsertQuizRequest>
{
    public const int MaxQuestions = 100;
    public const int MaxPassages = 20;
    public const int MaxTimeLimitMinutes = 300;

    public UpsertQuizRequestValidator()
    {
        RuleFor(x => x.PassPercent).InclusiveBetween(1, 100).WithMessage("Ngưỡng đạt phải từ 1 đến 100%.");
        RuleFor(x => x.Questions).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Quiz cần ít nhất một câu hỏi.")
            .Must(questions => questions.Count <= MaxQuestions).WithMessage($"Quiz tối đa {MaxQuestions} câu hỏi.")
            .Must(questions => questions.All(q => q is not null)).WithMessage("Câu hỏi không hợp lệ.")
            .Must(questions => AreDistinct(questions.Select(q => q.Id))).WithMessage("Một câu hỏi bị gửi lặp lại.");
        // Beyond a limit every item could add errors of its own.
        When(x => x.Questions?.Count <= MaxQuestions, () =>
            RuleForEach(x => x.Questions).SetValidator(new UpsertQuizQuestionRequestValidator()));

        RuleFor(x => x.TimeLimitMinutes).InclusiveBetween(1, MaxTimeLimitMinutes)
            .WithMessage($"Giới hạn thời gian phải từ 1 đến {MaxTimeLimitMinutes} phút, hoặc để trống.");
        RuleFor(x => x.Passages).Cascade(CascadeMode.Stop)
            .Must(passages => passages is null || passages.Count <= MaxPassages).WithMessage($"Quiz tối đa {MaxPassages} bài đọc.")
            .Must(passages => passages is null || passages.All(p => p is not null)).WithMessage("Bài đọc không hợp lệ.")
            .Must(passages => passages is null || AreDistinct(passages.Select(p => p.Id))).WithMessage("Một bài đọc bị gửi lặp lại.");
        When(x => x.Passages?.Count <= MaxPassages, () =>
            RuleForEach(x => x.Passages).SetValidator(new UpsertQuizPassageRequestValidator()));
        RuleFor(x => x).Custom(CheckPassageQuestions);
    }

    private static bool AreDistinct(IEnumerable<Guid?> ids)
    {
        var given = ids.Where(id => id.HasValue).ToList();
        return given.Distinct().Count() == given.Count;
    }

    /// <summary>Every passage has questions, and they stand next to each other.</summary>
    private static void CheckPassageQuestions(UpsertQuizRequest request, ValidationContext<UpsertQuizRequest> context)
    {
        // Those rules have failed already, and every item here would add an error of its own.
        if (request.Questions is null || request.Questions.Count > MaxQuestions || request.Questions.Any(q => q is null))
            return;
        if (request.Passages is { } passages && (passages.Count > MaxPassages || passages.Any(p => p is null)))
            return;

        var passageCount = request.Passages?.Count ?? 0;
        var positions = new List<int>[passageCount];
        for (var i = 0; i < passageCount; i++)
            positions[i] = [];
        for (var i = 0; i < request.Questions.Count; i++)
        {
            if (request.Questions[i].PassageIndex is not { } index)
                continue;
            if (index < 0 || index >= passageCount)
                context.AddFailure($"questions[{i}].PassageIndex", "Bài đọc của câu hỏi không hợp lệ.");
            else
                positions[index].Add(i);
        }

        for (var i = 0; i < passageCount; i++)
        {
            if (positions[i].Count == 0)
                context.AddFailure($"passages[{i}]", "Bài đọc cần có ít nhất một câu hỏi.");
            else if (positions[i][^1] - positions[i][0] != positions[i].Count - 1)
                context.AddFailure($"passages[{i}]", "Các câu của cùng một bài đọc phải đứng liền nhau.");
        }
    }
}
