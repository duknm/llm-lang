// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, kiểm tra biên 25 giờ cộng dung sai đồng hồ

using Llm.Application.Common.Exceptions;
using Llm.Application.Reviews;
using Llm.Application.Tests.TestSupport;

namespace Llm.Application.Tests.Reviews;

public class LocalDayTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 3, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan Tick = TimeSpan.FromTicks(1);
    private static readonly TimeSpan Skew = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan LongestDay = TimeSpan.FromHours(25);

    private readonly FixedClock _clock = new(Now);

    [Fact]
    public void CheckStart_AllowsTheLongestDayPlusClockSkew_AndNothingMore()
    {
        var earliest = Now - LongestDay - Skew;
        var latest = Now + Skew;

        Assert.Equal(earliest.UtcDateTime, LocalDay.CheckStart(earliest, _clock));
        Assert.Equal(latest.UtcDateTime, LocalDay.CheckStart(latest, _clock));
        Assert.Throws<BadRequestException>(() => LocalDay.CheckStart(earliest - Tick, _clock));
        Assert.Throws<BadRequestException>(() => LocalDay.CheckStart(latest + Tick, _clock));
    }

    [Fact]
    public void CheckEnd_AllowsTheLongestDayPlusClockSkew_AndNothingMore()
    {
        var latest = Now + LongestDay + Skew;

        Assert.Equal(latest.UtcDateTime, LocalDay.CheckEnd(latest, _clock));
        Assert.Throws<BadRequestException>(() => LocalDay.CheckEnd(latest + Tick, _clock));
    }
}
