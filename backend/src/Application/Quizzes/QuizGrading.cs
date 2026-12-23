// LỊCH SỬ THAY ĐỔI
// 2026-12-23: coi ‘ và ＇ cũng là dấu '
// 2026-12-23: tạo file

using System.Text;
using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Quizzes;

/// <summary>Grading rules. They never depend on the language being learned.</summary>
public static class QuizGrading
{
    /// <summary>The form in which quiz texts are stored: trimmed and composed (NFC).</summary>
    public static string Clean(string text) => text.Trim().Normalize(NormalizationForm.FormC);

    public static bool IsCorrect(QuizQuestion question, string given)
    {
        if (string.IsNullOrWhiteSpace(given))
            return false;

        // A choice is sent back exactly as it was shown, so "china" is not "China".
        if (question.Type == QuizQuestionType.SingleChoice)
            return question.Answers.Contains(given);

        var typed = NormalizeTyped(given);
        return question.Answers.Any(answer => NormalizeTyped(answer) == typed);
    }

    /// <summary>Compares counts, not a rounded percentage: 79.6% does not reach 80%.</summary>
    public static bool IsPassed(int correct, int total, int passPercent) => correct * 100 >= passPercent * total;

    /// <summary>For display, rounded down.</summary>
    public static int ScorePercent(int correct, int total) => correct * 100 / total;

    /// <summary>Ignores case, extra spaces and the apostrophe style. Tone marks count: "ni" is not "nǐ".</summary>
    private static string NormalizeTyped(string text) =>
        string.Join(' ', text.Normalize(NormalizationForm.FormC).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
            .Replace('‘', '\'').Replace('’', '\'').Replace('＇', '\'')
            .ToLowerInvariant();
}
