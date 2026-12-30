// LỊCH SỬ THAY ĐỔI
// 2026-12-30: lời báo không có khoảng trắng thừa quanh đáp án
// 2026-12-30: tạo file, đọc và so các câu trả lời là số

using System.Text.Json;
using Llm.Application.Quizzes;
using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.Quizzes;

public class NumberAnswerTests
{
    /// <summary>Numbers: for each number all its meanings as "numerator/denominator"; null when it cannot be read.</summary>
    public record ReadCase(string Text, string[][]? Numbers);

    private static readonly ReadCase[] ReadCases = JsonSerializer.Deserialize<ReadCase[]>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Quizzes", "number-cases.json")), JsonSerializerOptions.Web)!;

    public static TheoryData<string> Texts => new(ReadCases.Select(c => c.Text));

    /// <summary>The frontend runs the same cases (numberAnswer.test.ts).</summary>
    [Theory]
    [MemberData(nameof(Texts))]
    public void Read_FindsEveryMeaning(string text)
    {
        static IEnumerable<string>? Sorted(IEnumerable<IEnumerable<string>>? numbers) =>
            numbers?.Select(meanings => string.Join(" | ", meanings.Order(StringComparer.Ordinal)));

        Assert.Equal(Sorted(ReadCases.Single(c => c.Text == text).Numbers), Sorted(NumberAnswer.Read(text)));
    }

    [Theory]
    [InlineData("0,5", "0.5", true)]
    [InlineData("0,5", "1/2", true)]
    [InlineData("0,5", "2/4", true)]
    [InlineData("1/2", "0,50", true)]
    [InlineData("1/3", "0,333333333333333333333333333333", false)]
    [InlineData("0,1", "0,10000000000000000000000000000000001", false)]
    [InlineData("1,5", "1 1/2", true)]
    [InlineData("-1,5", "\u22121 1/2", true)]
    [InlineData("-3", "3", false)]
    [InlineData("0", "-0", true)]
    [InlineData("1234", "1.234", true)] // one of its meanings
    [InlineData("1,234", "1.234", true)]
    [InlineData("1234", "1,234", false)]
    [InlineData("1234", "1 234", true)]
    [InlineData("4", "1 200/300", true)]
    [InlineData("5/3", "1 200/300", true)]
    [InlineData("2;3", "3; 2", true)]
    [InlineData("2;3", "2", false)]
    [InlineData("2;3", "2;2", false)]
    [InlineData("2", "2;2", false)]
    [InlineData("2;2", "2;2", true)]
    [InlineData("2;2;3", "2;3;3", false)]
    [InlineData("0,5; -1", "-1; 2/4", true)]
    // The first number fits both, so it has to give way to the second.
    [InlineData("1234; 1,234", "1.234; 1234", true)]
    [InlineData("1234; 1,234", "1.234; 1,234", true)]
    [InlineData("1234; 1,234", "1.234; 1.234", true)]
    [InlineData("1234; 1,234", "1234; 1234", false)]
    [InlineData("5", "5 cm", false)]
    [InlineData("5", "x = 5", false)]
    [InlineData("5", "5%", false)]
    [InlineData("5", " ", false)]
    [InlineData("5", ";", false)]
    public void IsCorrect_ComparesTheValue(string answer, string given, bool correct) =>
        Assert.Equal(correct, QuizGrading.IsCorrect(new QuizQuestion { Type = QuizQuestionType.NumberAnswer, Answers = [answer] }, given));

    [Fact]
    public void IsCorrect_TakesAnyOfTheAnswers_WithoutATolerance()
    {
        var question = new QuizQuestion { Type = QuizQuestionType.NumberAnswer, Answers = ["3,14", "3,142"] };

        Assert.True(QuizGrading.IsCorrect(question, "3.14"));
        Assert.True(QuizGrading.IsCorrect(question, "3.142"));
        Assert.False(QuizGrading.IsCorrect(question, "3,141"));
    }

    [Theory]
    [InlineData("0,5", "1/2", true)]
    [InlineData("2; 0,5", "2/4;2", true)]
    [InlineData("1.234", "1234/1", false)]
    [InlineData("1.234", "1,234", false)]
    [InlineData("1.234", "1.2340", false)]
    [InlineData("2", "2;2", false)]
    [InlineData("5 CM", "5 cm.", true)] // not numbers: like typed answers
    [InlineData("5 cm", "5", false)]
    public void GroupKey_IsTheSame_ForTheSameNumbers(string a, string b, bool same) =>
        Assert.Equal(same, QuizGrading.GroupKey(QuizQuestionType.NumberAnswer, a) == QuizGrading.GroupKey(QuizQuestionType.NumberAnswer, b));

    [Fact]
    public void GroupKey_OfTypedAnswers_IsStillTheText() =>
        Assert.NotEqual(QuizGrading.GroupKey(QuizQuestionType.TypedAnswer, "0,5"), QuizGrading.GroupKey(QuizQuestionType.TypedAnswer, "0.5"));

    [Theory]
    [InlineData("3,142", null)]
    [InlineData("1000", null)]
    [InlineData("1 200/100", null)]
    [InlineData("1; 2; 3; 4; 5; 6", null)]
    [InlineData("1.234", "Đáp án \"1.234\" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.")]
    [InlineData("2; -0.500; -1.050", "Đáp án \"2; -0.500; -1.050\" có nhiều cách hiểu. Hãy viết -1050 hoặc -1,05.")]
    [InlineData("1 200/300", "Đáp án \"1 200/300\" có nhiều cách hiểu. Hãy viết 4 hoặc 5/3.")]
    [InlineData("5 cm", "Đáp án \"5 cm\" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.")]
    [InlineData("  1.234 ", "Đáp án \"1.234\" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.")]
    [InlineData(" 5 cm\n", "Đáp án \"5 cm\" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.")]
    [InlineData("1;2;3;4;5;6;7", "Đáp án \"1;2;3;4;5;6;7\" có quá nhiều số, tối đa 6 số.")]
    public void FindProblem_SaysHowToWriteTheAnswer(string answer, string? problem) =>
        Assert.Equal(problem, NumberAnswer.FindProblem(answer));
}
