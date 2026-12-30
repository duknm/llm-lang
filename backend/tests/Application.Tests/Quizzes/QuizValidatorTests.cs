// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca câu trả lời bằng số
// 2026-12-29: thêm ca mã lần nộp rỗng
// 2026-12-28: thêm ca quá giới hạn thì không kiểm tra từng câu, từng bài đọc; đo độ dài như lúc lưu
// 2026-12-28: thêm ca danh sách bài đọc đã sai thì chỉ có một lỗi
// 2026-12-28: thêm giới hạn thời gian, giới hạn của bài đọc, câu liền nhau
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
    public void ChecksNumberAnswers()
    {
        var number = Typed with { Type = QuizQuestionType.NumberAnswer, Answers = ["1/2"] };
        string[] Errors(UpsertQuizQuestionRequest question) => new UpsertQuizRequestValidator()
            .Validate(new UpsertQuizRequest([question], 80)).Errors.Select(e => $"{e.PropertyName}: {e.ErrorMessage}").ToArray();

        Assert.Empty(Errors(number));
        Assert.Empty(Errors(number with { Options = [], Answers = Repeat(10) }));
        Assert.Equal(["Questions[0].Options: Câu trả lời bằng số không có lựa chọn."], Errors(number with { Options = ["1/2", "1"] }));
        foreach (var answers in new[] { null, [], Repeat(11) })
            Assert.Equal(["Questions[0].Answers: Câu trả lời bằng số cần 1 đến 10 đáp án."], Errors(number with { Answers = answers! }));
        foreach (var text in new[] { null, " ", new string('9', 301) })
            Assert.StartsWith("Questions[0].Answers: Mỗi đáp án cần có chữ", Assert.Single(Errors(number with { Answers = [text!] })));
        // Every wrong answer is named.
        Assert.Equal(
            ["Questions[0].Answers: Đáp án \"1.234\" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.",
             "Questions[0].Answers: Đáp án \"nửa\" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị."],
            Errors(number with { Answers = ["1.234", "0,5", "nửa"] }));
        // Only for this type.
        Assert.Empty(Errors(Typed with { Answers = ["1.234", "nửa"] }));
    }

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

    private static string[] Errors(UpsertQuizRequest request) =>
        new UpsertQuizRequestValidator().Validate(request).Errors.Select(e => e.PropertyName).ToArray();

    private static UpsertQuizRequest WithPassages(int passageCount, params int?[] passageOfQuestion) => new(
        passageOfQuestion.Select(index => Typed with { PassageIndex = index }).ToList(), 80, null,
        Enumerable.Range(0, passageCount).Select(i => new UpsertQuizPassageRequest(null, null, $"Text {i}", null)).ToList());

    [Theory]
    [InlineData(null, true)]
    [InlineData(0, false)]
    [InlineData(1, true)]
    [InlineData(300, true)]
    [InlineData(301, false)]
    public void LimitsTimeLimit(int? minutes, bool valid) =>
        Assert.Equal(valid ? [] : ["TimeLimitMinutes"], Errors(new([Typed], 80, null, [], minutes)));

    [Fact]
    public void PassageQuestions_MustExist_AndStandTogether()
    {
        Assert.Empty(Errors(WithPassages(0, null, null)));
        Assert.Empty(Errors(WithPassages(2, null, 1, 1, null, 0)));
        Assert.Equal(["passages[1]"], Errors(WithPassages(2, 0, null)));
        Assert.Equal(["passages[0]"], Errors(WithPassages(1, 0, null, 0)));
        Assert.Equal(["passages[0]"], Errors(WithPassages(2, 0, 1, 0)));
        Assert.Equal(["questions[1].PassageIndex"], Errors(WithPassages(1, 0, 1)));
        Assert.Equal(["questions[0].PassageIndex"], Errors(WithPassages(0, -1)));
        Assert.Equal(["questions[0].PassageIndex"], Errors(new([Typed with { PassageIndex = 0 }])));
    }

    /// <summary>The questions also point to a passage that does not exist, which is an error of each of them.</summary>
    [Fact]
    public void BeyondTheLimits_ItemsAreNotChecked()
    {
        var question = new UpsertQuizQuestionRequest(null, null, null!, null, null, null, null, PassageIndex: 0);
        var passage = new UpsertQuizPassageRequest(null, null, null!, null);
        static T[] Many<T>(T item, int count) => Enumerable.Repeat(item, count).ToArray();

        Assert.Equal(300, Errors(new(Many(question, 100))).Length);
        Assert.Equal(["Questions"], Errors(new(Many(question, 101))));
        Assert.Equal(40, Errors(new([Typed], 80, null, Many(passage, 20))).Length);
        Assert.Equal(["Passages"], Errors(new([Typed], 80, null, Many(passage, 21))));
        // Passages without questions are not reported either while the questions are unchecked.
        Assert.Equal(["Questions", "Passages"], Errors(new(Many(question, 101), 80, null, Many(passage, 21))));
    }

    [Fact]
    public void MeasuresTextsAsStored()
    {
        // Two characters once composed.
        static string Grows(int count) => string.Concat(Enumerable.Repeat("\u0958", count));
        string[] Texts(string prompt, string? audioText, string? explanation) =>
            Errors(new([Typed with { Prompt = prompt, AudioText = audioText, Explanation = explanation }]));

        Assert.Empty(Texts(Grows(500), Grows(250), Grows(1000)));
        Assert.Equal(["Questions[0].Prompt", "Questions[0].AudioText", "Questions[0].Explanation"],
            Texts(Grows(501), Grows(251), Grows(1001)));
        // Spaces at the ends are not stored.
        Assert.Empty(Texts(new string('a', 1000) + " ", new string('a', 500) + " ", new string('a', 2000) + " "));
    }

    [Fact]
    public void LimitsPassages()
    {
        int?[] OneEach(int count) => Enumerable.Range(0, count).Select(i => (int?)i).ToArray();
        string[] Text(string? title, string content, string? source, Guid? id = null) =>
            Errors(new([Typed with { PassageIndex = 0 }], 80, null, [new(id, title, content, source)]));

        Assert.Empty(Errors(WithPassages(20, OneEach(20))));
        Assert.Equal(["Passages"], Errors(WithPassages(21, OneEach(21))));
        Assert.Empty(Text(new string('a', 200), new string('a', 10_000), new string('a', 300)));
        Assert.Equal(["Passages[0].Title"], Text(new string('a', 201), "x", null));
        Assert.Equal(["Passages[0].Content"], Text(null, new string('a', 10_001), null));
        Assert.Equal(["Passages[0].Content"], Text(null, " ", null));
        Assert.Equal(["Passages[0].Content"], Text(null, null!, null));
        Assert.Equal(["Passages[0].Source"], Text(null, "x", new string('a', 301)));
        Assert.Equal(["Passages[0].Title"], Text("\0", "x", null));
        Assert.Equal(["Passages[0].Content"], Text(null, "x\0", null));
        Assert.Equal(["Passages[0].Source"], Text(null, "x", "\0"));
        Assert.Equal(["Passages"], Errors(new([Typed with { PassageIndex = 0 }], 80, null, [null!])));

        // The list itself is wrong, so its passages are not checked for questions.
        Assert.Equal(["Passages"], Errors(new([Typed], 80, null, [null!])));
        Assert.Equal(["Passages"], Errors(WithPassages(21, null, null)));

        var same = new UpsertQuizPassageRequest(Guid.NewGuid(), null, "x", null);
        Assert.Equal(["Passages"], Errors(
            new([Typed with { PassageIndex = 0 }, Typed with { PassageIndex = 1 }], 80, null, [same, same])));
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
        Assert.True(validator.Validate(new SubmitQuizRequest([new(id, "a")], Guid.NewGuid())).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([new(id, "a")], Guid.Empty)).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest([])).IsValid);
        Assert.False(validator.Validate(new SubmitQuizRequest(null!)).IsValid);
    }
}
