// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm CleanAll, RevisionOf (chuyển từ QuizManageService, MistakeService) để ghép đề dùng chung
// 2026-12-30: chấm câu trả lời bằng số; thêm GroupKey
// 2026-12-29: NormalizeTyped thành public để gộp các câu trả lời sai giống nhau
// 2026-12-28: câu gõ bỏ qua dấu kết thúc câu ở cuối
// 2026-12-24: tách CleanLine để ghép từ của bài dùng chung
// 2026-12-23: câu gõ bỏ qua ký tự ẩn khi copy từ web (U+200B, U+2060, U+FEFF)
// 2026-12-23: thêm CleanOptional (chuyển từ QuizManageService)
// 2026-12-23: coi ‘ và ＇ cũng là dấu '
// 2026-12-23: tạo file

using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Quizzes;

/// <summary>Grading rules. They never depend on the language being learned.</summary>
public static class QuizGrading
{
    /// <summary>The form in which quiz texts are stored: trimmed and composed (NFC).</summary>
    public static string Clean(string text) => text.Trim().Normalize(NormalizationForm.FormC);

    /// <summary>Like Clean; a blank text becomes null.</summary>
    public static string? CleanOptional(string? text) => string.IsNullOrWhiteSpace(text) ? null : Clean(text);

    public static List<string> CleanAll(IEnumerable<string?>? values) => values?.Select(v => Clean(v ?? string.Empty)).ToList() ?? [];

    /// <summary>
    /// The same for questions that count as one, and another one after every edit that changes what is asked or right.
    /// The texts must be as they are stored.
    /// </summary>
    public static string RevisionOf(QuizQuestion q, string? passageTitle, string? passageContent) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new object?[] { q.Type, q.Prompt, q.Options, q.Answers, q.AudioText, passageTitle, passageContent })))[..32];

    /// <summary>
    /// One line without invisible characters copied from web pages, like cleanText in the frontend.
    /// U+200C and U+200D are kept: some languages spell words with them.
    /// </summary>
    public static string CleanLine(string text) =>
        string.Join(' ', text.Replace("\u200B", "").Replace("\u2060", "").Replace("\uFEFF", "")
            .Normalize(NormalizationForm.FormC).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    public static bool IsCorrect(QuizQuestion question, string given)
    {
        if (string.IsNullOrWhiteSpace(given))
            return false;

        // A choice is sent back exactly as it was shown, so "china" is not "China".
        if (question.Type == QuizQuestionType.SingleChoice)
            return question.Answers.Contains(given);

        if (question.Type == QuizQuestionType.NumberAnswer)
            return question.Answers.Any(answer => NumberAnswer.Matches(answer, given));

        var typed = NormalizeTyped(given);
        return question.Answers.Any(answer => NormalizeTyped(answer) == typed);
    }

    /// <summary>The same for typed answers that count as one: numbers by their value, everything else by NormalizeTyped.</summary>
    public static string GroupKey(QuizQuestionType type, string given) =>
        // No stored text has \0, so a number never meets a text that looks like its key.
        type == QuizQuestionType.NumberAnswer && NumberAnswer.KeyOf(given) is { } key ? $"\0{key}" : NormalizeTyped(given);

    /// <summary>Compares counts, not a rounded percentage: 79.6% does not reach 80%.</summary>
    public static bool IsPassed(int correct, int total, int passPercent) => correct * 100 >= passPercent * total;

    /// <summary>For display, rounded down.</summary>
    public static int ScorePercent(int correct, int total) => correct * 100 / total;

    /// <summary>
    /// Ignores case, the apostrophe style, the marks that end a sentence and what CleanLine removes.
    /// Tone marks count: "ni" is not "nǐ". A text of nothing but end marks is kept, so that "?" is not "!".
    /// </summary>
    public static string NormalizeTyped(string text)
    {
        var line = CleanLine(text)
            .Replace('‘', '\'').Replace('’', '\'').Replace('＇', '\'')
            .ToLowerInvariant();
        var withoutEnd = line.TrimEnd('.', '!', '?', '。', '！', '？', ' ');
        return withoutEnd.Length == 0 ? line : withoutEnd;
    }
}
