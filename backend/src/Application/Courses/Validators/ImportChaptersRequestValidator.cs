// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using FluentValidation;
using Llm.Application.Courses.Dtos;

namespace Llm.Application.Courses.Validators;

public class ImportChaptersRequestValidator : AbstractValidator<ImportChaptersRequest>
{
    public const int MaxChapters = 20;
    public const int MaxLessonsPerChapter = 100;
    public const int MaxLessons = 200;

    public ImportChaptersRequestValidator()
    {
        RuleFor(x => x.Chapters).Custom((chapters, context) =>
        {
            if (FindSizeError(chapters) is { } error)
                context.AddFailure(error);
        });
        // Beyond the limits every item could add errors of its own.
        When(x => FindSizeError(x.Chapters) is null, () =>
        {
            RuleForEach(x => x.Chapters).SetValidator(new ImportChapterRequestValidator());
            RuleFor(x => x).Custom(ReportRepeatedTitles);
        });
    }

    private static string? FindSizeError(IReadOnlyList<ImportChapterRequest>? chapters)
    {
        if (chapters is null or { Count: 0 })
            return "Cần có ít nhất một chương.";
        if (chapters.Count > MaxChapters)
            return $"Mỗi lần nhập tối đa {MaxChapters} chương, file này có {chapters.Count} chương.";
        if (chapters.Any(c => c is null))
            return "Chương không hợp lệ.";

        var lessonCounts = chapters.Select(c => c.Lessons?.Count ?? 0).ToList();
        var tooLong = lessonCounts.FindIndex(count => count > MaxLessonsPerChapter);
        if (tooLong >= 0)
            return $"Mỗi chương tối đa {MaxLessonsPerChapter} bài, chương {tooLong + 1} có {lessonCounts[tooLong]} bài.";
        return lessonCounts.Sum() > MaxLessons
            ? $"Mỗi lần nhập tối đa {MaxLessons} bài, file này có {lessonCounts.Sum()} bài."
            : null;
    }

    private static void ReportRepeatedTitles(ImportChaptersRequest request, ValidationContext<ImportChaptersRequest> context)
    {
        var firstPositions = new Dictionary<string, int>();
        for (var i = 0; i < request.Chapters!.Count; i++)
        {
            // A missing title is reported by the validator of the chapter.
            if (request.Chapters[i].Title is not { } title || string.IsNullOrWhiteSpace(title))
                continue;
            var key = CourseManageService.ChapterTitleKey(title);
            if (!firstPositions.TryAdd(key, i + 1))
                context.AddFailure($"Chapters[{i}].Title", $"Tên chương \"{title.Trim()}\" trùng với chương {firstPositions[key]}.");
        }
    }
}
