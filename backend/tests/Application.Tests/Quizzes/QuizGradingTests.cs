// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm ca dấu kết thúc câu ở cuối câu gõ
// 2026-12-23: thêm ca ký tự ẩn
// 2026-12-23: thêm ca các kiểu dấu '
// 2026-12-23: tạo file

using Llm.Application.Quizzes;
using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.Quizzes;

public class QuizGradingTests
{
    private static QuizQuestion Typed(params string[] answers) =>
        new() { Type = QuizQuestionType.TypedAnswer, Answers = [.. answers] };

    [Theory]
    [InlineData("nǐ hǎo", "nǐ hǎo", true)]
    [InlineData("nǐ hǎo", "ni\u030C ha\u030Co", true)] // combining tone marks
    [InlineData("ni\u030C", "nǐ", true)]
    [InlineData("nǐ hǎo", "  NǏ \u3000 HǍO ", true)]
    [InlineData("Xi'an", "xi’an", true)]
    [InlineData("Xi’an", "xi'an", true)]
    [InlineData("Xi'an", "xi‘an", true)]
    [InlineData("Xi'an", "xi＇an", true)]
    [InlineData("Xi＇an", "xi‘an", true)]
    [InlineData("nǐ hǎo", "\uFEFFnǐ\u200B hǎo\u2060", true)]
    [InlineData("nǐ\u200Bhǎo", "nǐhǎo", true)]
    [InlineData("نمی\u200Cخواهم", "نمیخواهم", false)] // a letter of its own in Persian
    [InlineData("क\u094D\u200Dष", "क\u094Dष", false)]
    [InlineData("nǐ", "ni", false)]
    [InlineData("nǐ", "ní", false)]
    [InlineData("nǐ hǎo", "nǐhǎo", false)]
    [InlineData("nǐ", "", false)]
    [InlineData("nǐ", "   ", false)]
    public void TypedAnswer_IsNormalized_ButKeepsToneMarks(string answer, string given, bool correct) =>
        Assert.Equal(correct, QuizGrading.IsCorrect(Typed(answer), given));

    [Theory]
    [InlineData("I like it.", "i like it", true)]
    [InlineData("I like it", "I like it .", true)]
    [InlineData("Really?", "really?!", true)]
    [InlineData("你好。", "你好", true)]
    [InlineData("你好", "你好！", true)]
    [InlineData("你好？", "你好...", true)]
    [InlineData("a.b", "ab", false)] // only at the end
    [InlineData("Yes, I do", "Yes I do", false)]
    [InlineData("do not", "don't", false)]
    [InlineData("?", "?", true)]
    [InlineData("?", "!", false)]
    [InlineData("?", ".", false)]
    [InlineData("yes", ".", false)]
    [InlineData(".", "yes", false)]
    public void TypedAnswer_IgnoresTheMarksThatEndASentence(string answer, string given, bool correct) =>
        Assert.Equal(correct, QuizGrading.IsCorrect(Typed(answer), given));

    [Fact]
    public void SingleChoice_KeepsEndMarksAndMarkup()
    {
        var question = new QuizQuestion
        {
            Type = QuizQuestionType.SingleChoice, Options = ["[u]ch[/u]air.", "chair", "[u]ch[/u]air"], Answers = ["[u]ch[/u]air."],
        };

        Assert.True(QuizGrading.IsCorrect(question, "[u]ch[/u]air."));
        Assert.False(QuizGrading.IsCorrect(question, "[u]ch[/u]air"));
        Assert.False(QuizGrading.IsCorrect(question, "chair"));
    }

    [Fact]
    public void TypedAnswer_AcceptsAnyListedAnswer() =>
        Assert.True(QuizGrading.IsCorrect(Typed("hello", "hi"), "Hi"));

    [Theory]
    [InlineData("China", true)]
    [InlineData("china", false)]
    [InlineData(" China", false)]
    [InlineData("", false)]
    public void SingleChoice_IsComparedExactly(string given, bool correct)
    {
        var question = new QuizQuestion { Type = QuizQuestionType.SingleChoice, Options = ["China", "china"], Answers = ["China"] };

        Assert.Equal(correct, QuizGrading.IsCorrect(question, given));
    }

    [Theory]
    [InlineData(39, 49, 80, false)] // 79.6%
    [InlineData(4, 5, 80, true)]
    [InlineData(2, 3, 67, false)] // 66.67%
    [InlineData(2, 3, 66, true)]
    [InlineData(99, 100, 100, false)]
    [InlineData(100, 100, 100, true)]
    [InlineData(0, 100, 1, false)]
    [InlineData(1, 100, 1, true)]
    public void IsPassed_ComparesTheUnroundedScore(int correct, int total, int passPercent, bool passed) =>
        Assert.Equal(passed, QuizGrading.IsPassed(correct, total, passPercent));

    [Fact]
    public void ScorePercent_IsRoundedDown() => Assert.Equal(79, QuizGrading.ScorePercent(39, 49));
}
