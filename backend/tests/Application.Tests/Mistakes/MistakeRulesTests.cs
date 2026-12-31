// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, quy tắc vào sổ và rời sổ câu sai

using Llm.Application.Mistakes;

namespace Llm.Application.Tests.Mistakes;

public class MistakeRulesTests
{
    private static readonly DateTime Start = new(2027, 1, 10, 12, 0, 0, DateTimeKind.Utc);

    /// <summary>"x0 v60": wrong at the start, right an hour later.</summary>
    private static MistakeState? StateOf(string events) => MistakeRules.StateOf(
        events.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(e => new AnswerEvent(Start.AddMinutes(int.Parse(e[1..])), e[0] == 'v')).ToList());

    [Theory]
    [InlineData("")]
    [InlineData("v0")]
    [InlineData("v0 v600")]
    public void Never_wrong_is_not_in_the_book(string events) => Assert.Null(StateOf(events));

    [Theory]
    // Events, right answers that count, minute from which another one counts, whether it has left.
    [InlineData("x0", 0, null, false)]
    [InlineData("v0 x10", 0, null, false)]
    [InlineData("x0 v60", 1, 540, false)]
    [InlineData("x0 v60 v539", 1, 540, false)]
    [InlineData("x0 v60 v540", 2, 1020, true)]
    // Three right answers close together are one; the wait starts at the first of them.
    [InlineData("x0 v1 v2 v3", 1, 481, false)]
    [InlineData("x0 v1 v2 v3 v481", 2, 961, true)]
    // A wrong answer starts all over, however many were right.
    [InlineData("x0 v60 x70 v80", 1, 560, false)]
    [InlineData("x0 v60 x600 v601", 1, 1081, false)]
    [InlineData("x0 v60 v600 x700", 0, null, false)]
    // Right before the first wrong answer does not count.
    [InlineData("v0 x500 v501", 1, 981, false)]
    public void Two_right_answers_eight_hours_apart_take_a_question_out(string events, int right, int? retryMinute, bool hasLeft)
    {
        var state = StateOf(events)!;
        Assert.Equal((right, retryMinute is { } m ? Start.AddMinutes(m) : (DateTime?)null, hasLeft), (state.RightCount, state.RetryAt, state.HasLeft));
    }

    [Fact]
    public void Is_due_again_exactly_eight_hours_after_the_first_right_answer()
    {
        Assert.True(StateOf("x0")!.IsDue(Start));
        var waiting = StateOf("x0 v0 v30")!;
        Assert.False(waiting.IsDue(Start.AddHours(8).AddTicks(-1)));
        Assert.True(waiting.IsDue(Start.AddHours(8)));
        Assert.False(StateOf("x0 v0 v480")!.IsDue(Start.AddDays(30)));
    }

    [Fact]
    public void Points_at_the_latest_wrong_answer() => Assert.Equal(2, StateOf("x0 v1 x2 v3")!.LastWrongIndex);
}
