// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm giới hạn của WordText
// 2026-12-23: tạo file

using Llm.Application.Quizzes.Dtos;
using Llm.Application.Quizzes.Validators;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.Quizzes;

public class QuizValidatorTests
{
    private static readonly UpsertQuizQuestionRequest Choice =
        new(null, QuizQuestionType.SingleChoice, "Prompt", null, ["a", "b"], ["a"], null);

    private static readonly UpsertQuizQuestionRequest Typed =
        new(null, QuizQuestionType.TypedAnswer, "Prompt", null, null, ["a"], null);

    private static bool IsValid(params UpsertQuizQuestionRequest[] questions) => IsValid(80, questions);

    private static bool IsValid(int passPercent, params UpsertQuizQuestionRequest[] questions) =>
        new UpsertQuizRequestValidator().Validate(new UpsertQuizRequest(questions, passPercent)).IsValid;

    private static string[] Repeat(int count) => Enumerable.Range(1, count).Select(i => $"{i}").ToArray();

    [Fact]
    public void AcceptsBothTypes() => Assert.True(IsValid(Choice, Typed));

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    [InlineData(100, true)]
    [InlineData(101, false)]
    public void LimitsPassPercent(int passPercent, bool valid) => Assert.Equal(valid, IsValid(passPercent, Typed));

    [Theory]
    [InlineData(0, false)]
    [InlineData(100, true)]
    [InlineData(101, false)]
    public void LimitsQuestionCount(int count, bool valid) =>
        Assert.Equal(valid, IsValid(Enumerable.Repeat(Typed, count).ToArray()));

    [Theory]
    [InlineData(1, false)]
    [InlineData(2, true)]
    [InlineData(6, true)]
    [InlineData(7, false)]
    public void LimitsOptionCount(int count, bool valid) =>
        Assert.Equal(valid, IsValid(Choice with { Options = Repeat(count), Answers = ["1"] }));

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    [InlineData(10, true)]
    [InlineData(11, false)]
    public void LimitsTypedAnswerCount(int count, bool valid) =>
        Assert.Equal(valid, IsValid(Typed with { Answers = Repeat(count) }));

    [Fact]
    public void ComparesOptionsExactly()
    {
        Assert.True(IsValid(Choice with { Options = ["China", "china"], Answers = ["China"] }));
        Assert.False(IsValid(Choice with { Options = ["China", "China"], Answers = ["China"] }));
        // Stored trimmed and composed, so these would become equal.
        Assert.False(IsValid(Choice with { Options = ["nǐ", "ni\u030C "], Answers = ["nǐ"] }));
    }

    [Fact]
    public void RequiresExactlyOneAnswerFromTheOptions()
    {
        Assert.False(IsValid(Choice with { Answers = ["c"] }));
        Assert.False(IsValid(Choice with { Answers = ["A"] }));
        Assert.False(IsValid(Choice with { Answers = ["a", "b"] }));
        Assert.False(IsValid(Choice with { Answers = [] }));
    }

    [Fact]
    public void RejectsBrokenShapes_WithoutThrowing()
    {
        Assert.False(IsValid((UpsertQuizQuestionRequest)null!));
        Assert.False(IsValid(Choice with { Options = [null!, "a"] }));
        Assert.False(IsValid(Choice with { Options = null, Answers = [null!] }));
        Assert.False(IsValid(Choice with { Answers = null }));
        Assert.False(IsValid(Typed with { Answers = [null!] }));
        Assert.False(IsValid(Typed with { Answers = [" "] }));
        Assert.False(IsValid(Typed with { Options = ["a"] }));
        Assert.False(IsValid(Typed with { Type = null }));
        Assert.False(IsValid(Typed with { Prompt = " " }));
        Assert.False(new UpsertQuizRequestValidator().Validate(new UpsertQuizRequest(null!)).IsValid);
    }

    [Fact]
    public void LimitsTextLengths()
    {
        Assert.False(IsValid(Typed with { Prompt = new string('a', 1001) }));
        Assert.False(IsValid(Typed with { AudioText = new string('a', 501) }));
        Assert.False(IsValid(Typed with { Explanation = new string('a', 2001) }));
        Assert.False(IsValid(Typed with { Answers = [new string('a', 301)] }));
        Assert.False(IsValid(Choice with { Options = ["a", new string('b', 301)] }));
        Assert.True(IsValid(Typed with { WordText = new string('a', 200) }));
        Assert.False(IsValid(Typed with { WordText = new string('a', 201) }));
        Assert.False(IsValid(Typed with { WordText = "a\0" }));
    }

    [Fact]
    public void RejectsRepeatedQuestionIds()
    {
        var id = Guid.NewGuid();
        Assert.False(IsValid(Typed with { Id = id }, Typed with { Id = id }));
    }

    [Fact]
    public void Submit_RejectsRepeatedQuestionsAndBrokenAnswers()
    {
        var validator = new SubmitQuizRequestValidator();
        var id = Guid.NewGuid();

        Assert.True(validator.Validate(new SubmitQuizRequest([new(id, null), new(Guid.NewGuid(), "a")])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([new(id, "a"), new(id, "b")])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([new(id, new string('a', 301))])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([new(id, "a\0")])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([null!])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest(null!)).IsValid);
    }
}
