// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, quy tắc vào sổ và rời sổ câu sai

namespace Llm.Application.Mistakes;

/// <summary>One answer of a learner to a question, right or wrong as it counts today.</summary>
public readonly record struct AnswerEvent(DateTime At, bool IsRight);

/// <summary>Where a question stands that was answered wrong at least once.</summary>
/// <param name="LastWrongIndex">Position of the latest wrong answer.</param>
/// <param name="RightCount">Right answers since then, without those that came too soon after another one.</param>
/// <param name="RetryAt">Until then another right answer would not count. Null when there is no right one yet.</param>
/// <param name="HasLeft">Answered right often enough: not in the book any more.</param>
public record MistakeState(int LastWrongIndex, int RightCount, DateTime? RetryAt, bool HasLeft)
{
    public bool IsDue(DateTime now) => !HasLeft && !(RetryAt > now);
}

public static class MistakeRules
{
    /// <summary>Right answers in a row that take a question out of the book.</summary>
    public const int RightAnswersNeeded = 2;

    /// <summary>The least time between two of them. A number of hours needs no time zone of the learner.</summary>
    public const int HoursBetween = 8;

    /// <param name="events">Oldest first.</param>
    /// <returns>Null when nothing was wrong.</returns>
    public static MistakeState? StateOf(IReadOnlyList<AnswerEvent> events)
    {
        var lastWrong = events.Count - 1;
        while (lastWrong >= 0 && events[lastWrong].IsRight)
            lastWrong--;
        if (lastWrong < 0)
            return null;

        var rightCount = 0;
        DateTime? retryAt = null;
        foreach (var (at, _) in events.Skip(lastWrong + 1))
        {
            if (at < retryAt)
                continue;
            rightCount++;
            retryAt = at.AddHours(HoursBetween);
        }
        return new MistakeState(lastWrong, rightCount, retryAt, rightCount >= RightAnswersNeeded);
    }
}
