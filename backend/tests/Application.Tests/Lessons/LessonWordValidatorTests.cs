// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm ca quá giới hạn thì không kiểm tra từng từ; đổi câu báo từ trùng
// 2026-12-24: thêm ca hai dòng cùng Id
// 2026-12-23: tạo file

using Llm.Application.Lessons.Dtos;
using Llm.Application.Lessons.Validators;

namespace Llm.Application.Tests.Lessons;

public class LessonWordValidatorTests
{
    private static readonly UpsertLessonWordRequest Word = new("你好", null, "nǐ hǎo", "xin chào", null);

    private static string[] Errors(params UpsertLessonWordRequest[] words) =>
        new UpsertLessonWordsRequestValidator().Validate(new UpsertLessonWordsRequest(0, words))
            .Errors.Select(e => e.ErrorMessage).ToArray();

    [Fact]
    public void AcceptsAnEmptyList_AndUpTo200Words()
    {
        static UpsertLessonWordRequest[] Many(int count) =>
            Enumerable.Range(1, count).Select(i => Word with { Text = $"{i}" }).ToArray();

        Assert.Empty(Errors());
        Assert.Empty(Errors(Many(200)));
        Assert.Equal(["Mỗi bài tối đa 200 từ."], Errors(Many(201)));
    }

    [Fact]
    public void BeyondTheLimit_WordsAreNotChecked()
    {
        var empty = new UpsertLessonWordRequest(null!, null, null, null!, null);

        Assert.Equal(400, Errors(Enumerable.Repeat(empty, 200).ToArray()).Length);
        Assert.Equal(["Mỗi bài tối đa 200 từ."], Errors(Enumerable.Repeat(empty, 201).ToArray()));
    }

    [Fact]
    public void LimitsTexts()
    {
        static string Text(int length) => new('a', length);

        Assert.Empty(Errors(new UpsertLessonWordRequest(Text(200), Text(200), Text(200), Text(300), Text(500))));
        Assert.Single(Errors(Word with { Text = Text(201) }));
        Assert.Single(Errors(Word with { TextAlt = Text(201) }));
        Assert.Single(Errors(Word with { Reading = Text(201) }));
        Assert.Single(Errors(Word with { MeaningVi = Text(301) }));
        Assert.Single(Errors(Word with { Example = Text(501) }));
        // Two characters once composed: 101 of them are stored as 202.
        Assert.Single(Errors(Word with { Text = string.Concat(Enumerable.Repeat("\u0958", 101)) }));
    }

    [Fact]
    public void RejectsMissingAndUnstorableTexts_WithoutThrowing()
    {
        Assert.Single(Errors(Word with { Text = " " }));
        Assert.Single(Errors(Word with { Text = null! }));
        Assert.Single(Errors(Word with { MeaningVi = null! }));
        Assert.Single(Errors(Word with { Text = "a\0" }));
        Assert.Single(Errors(Word with { TextAlt = "a\0" }));
        Assert.Single(Errors(Word with { Reading = "a\0" }));
        Assert.Single(Errors(Word with { MeaningVi = "a\0" }));
        Assert.Single(Errors(Word with { Example = "a\0" }));
        Assert.Single(Errors((UpsertLessonWordRequest)null!));
        Assert.False(new UpsertLessonWordsRequestValidator().Validate(new UpsertLessonWordsRequest(0, null!)).IsValid);
    }

    [Fact]
    public void RejectsTheSameIdTwice()
    {
        var id = Guid.NewGuid();

        Assert.Empty(Errors(Word with { Id = id }, Word with { Text = "人" }, Word with { Text = "好" }));
        Assert.StartsWith("Dòng 3 và dòng 1 ", Assert.Single(
            Errors(Word with { Id = id }, Word with { Text = "人", Id = Guid.NewGuid() }, Word with { Text = "好", Id = id })));
    }

    [Fact]
    public void NamesTheRepeatedRow_ComparingTextsAsStored()
    {
        var other = Word with { MeaningVi = "chào" };
        var sameOnceStored = new UpsertLessonWordRequest(" 你好", "x", "ni\u030C ha\u030Co ", "xin chào ", "ví dụ");

        Assert.Equal(["Từ thứ 3 trùng với từ thứ 1."], Errors(Word, other, sameOnceStored));
        Assert.Empty(Errors(Word, other, Word with { Reading = null }, Word with { Text = "您好" }));
        Assert.Equal(["Từ thứ 2 trùng với từ thứ 1."], Errors(Word with { Reading = null }, Word with { Reading = " " }));
    }
}
