// LỊCH SỬ THAY ĐỔI
// 2026-12-28: quá giới hạn thì không kiểm tra từng từ; câu báo từ trùng dùng được cho cả nhập từ file
// 2026-12-24: báo lỗi khi hai dòng gửi cùng một Id
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes;

namespace Llm.Application.Lessons.Validators;

public class UpsertLessonWordsRequestValidator : AbstractValidator<UpsertLessonWordsRequest>
{
    public const int MaxWords = 200;

    public UpsertLessonWordsRequestValidator()
    {
        RuleFor(x => x.Words).Cascade(CascadeMode.Stop)
            .NotNull().WithMessage("Thiếu danh sách từ.")
            .Must(words => words.Count <= MaxWords).WithMessage($"Mỗi bài tối đa {MaxWords} từ.")
            .Must(words => words.All(w => w is not null)).WithMessage("Danh sách từ không hợp lệ.")
            .Custom(ReportDuplicates)
            .Custom(ReportRepeatedIds);
        // Beyond the limit every word could add errors of its own.
        When(x => x.Words?.Count <= MaxWords, () =>
            RuleForEach(x => x.Words).SetValidator(new UpsertLessonWordRequestValidator()));
    }

    private static void ReportRepeatedIds(
        IReadOnlyList<UpsertLessonWordRequest> words, ValidationContext<UpsertLessonWordsRequest> context)
    {
        var firstRows = new Dictionary<Guid, int>();
        for (var i = 0; i < words.Count; i++)
        {
            if (words[i].Id is { } id && !firstRows.TryAdd(id, i + 1))
                context.AddFailure($"Dòng {i + 1} và dòng {firstRows[id]} cùng trỏ tới một từ đã lưu. Vui lòng mở lại danh sách từ.");
        }
    }

    private static void ReportDuplicates(
        IReadOnlyList<UpsertLessonWordRequest> words, ValidationContext<UpsertLessonWordsRequest> context)
    {
        var firstRows = new Dictionary<(string, string, string), int>();
        for (var i = 0; i < words.Count; i++)
        {
            var word = words[i];
            // Missing texts are reported by the validator of the word.
            if (string.IsNullOrWhiteSpace(word.Text) || string.IsNullOrWhiteSpace(word.MeaningVi))
                continue;

            var key = (QuizGrading.Clean(word.Text), QuizGrading.Clean(word.Reading ?? ""), QuizGrading.Clean(word.MeaningVi));
            if (!firstRows.TryAdd(key, i + 1))
                context.AddFailure($"Từ thứ {i + 1} trùng với từ thứ {firstRows[key]}.");
        }
    }
}
