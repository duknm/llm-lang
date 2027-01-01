// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;
using static Llm.Application.Common.StorableText;

namespace Llm.Application.Quizzes.Validators;

public class QuizMixRequestValidator : AbstractValidator<QuizMixRequest>
{
    public const int MaxAvoidQuestions = 300;
    public const int MaxAvoidPassages = 100;
    private const int MaxPicks = 1000;

    public QuizMixRequestValidator()
    {
        RuleFor(x => x.Picks).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Vui lòng nhập số câu cần lấy.")
            .Must(picks => picks!.Count <= MaxPicks).WithMessage("Có quá nhiều chương, bài được chọn.")
            .Must(picks => picks!.All(p => p is not null && p.ChapterId is null != p.LessonId is null))
            .WithMessage("Mỗi mục cần đúng một chương hoặc một bài.")
            .Must(picks => picks!.All(p => p.Count is >= 1 and <= UpsertQuizRequestValidator.MaxQuestions)
                && picks!.Sum(p => p.Count) <= UpsertQuizRequestValidator.MaxQuestions)
            .WithMessage($"Mỗi lần lấy từ 1 đến {UpsertQuizRequestValidator.MaxQuestions} câu.");
        RuleFor(x => x.Types).Must(types => types is null || (types.Count is > 0 and <= 10 && types.All(Enum.IsDefined)))
            .WithMessage("Vui lòng chọn ít nhất một loại câu.");
        RuleFor(x => x.PassageRoom).InclusiveBetween(0, UpsertQuizRequestValidator.MaxPassages)
            .WithMessage($"Quiz tối đa {UpsertQuizRequestValidator.MaxPassages} bài đọc.");

        // Only what protects the API. Whether a question is finished does not matter here: it just will not be a copy.
        RuleFor(x => x.Avoid).Cascade(CascadeMode.Stop)
            .Must(avoid => (avoid?.Questions?.Count ?? 0) <= MaxAvoidQuestions && (avoid?.Passages?.Count ?? 0) <= MaxAvoidPassages)
            .WithMessage("Có quá nhiều câu cần tránh.")
            .Must(avoid => TextsOf(avoid).All(t => Fits(t.Text, t.MaxLength)) && ListsOf(avoid).All(list => list.Count <= 10))
            .WithMessage("Có câu cần tránh quá dài.")
            .Must(avoid => TextsOf(avoid).All(t => IsStorable(t.Text))).WithMessage("Câu cần tránh có ký tự không hợp lệ.");
    }

    private static IEnumerable<QuizMixAvoidQuestion> QuestionsOf(QuizMixAvoid? avoid) => avoid?.Questions?.Where(q => q is not null) ?? [];

    private static IEnumerable<IReadOnlyList<string?>> ListsOf(QuizMixAvoid? avoid) =>
        QuestionsOf(avoid).SelectMany(q => new[] { q.Options ?? [], q.Answers ?? [] });

    private static IEnumerable<(string? Text, int MaxLength)> TextsOf(QuizMixAvoid? avoid) =>
    [
        .. QuestionsOf(avoid).SelectMany(q => new[] { (q.Prompt, 1000), (q.AudioText, 500) }),
        .. ListsOf(avoid).SelectMany(list => list.Select(text => (text, UpsertQuizQuestionRequestValidator.MaxAnswerLength))),
        .. (avoid?.Passages?.Where(p => p is not null) ?? []).SelectMany(p => new[] { (p.Title, 200), (p.Content, 10_000) }),
    ];
}
