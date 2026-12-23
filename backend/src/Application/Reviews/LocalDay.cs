// LỊCH SỬ THAY ĐỔI
// 2026-12-23: cộng dung sai đồng hồ vào cả hai đầu kiểm tra
// 2026-12-23: tạo file

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;

namespace Llm.Application.Reviews;

/// <summary>
/// The learner's local day comes from the client as UTC instants, so no time zone is stored.
/// 25 hours is the longest possible day (when daylight saving time ends).
/// </summary>
public static class LocalDay
{
    public static readonly TimeSpan MaxLength = TimeSpan.FromHours(25);

    /// <summary>How far a client clock may be from the server's, in either direction.</summary>
    public static readonly TimeSpan ClockSkew = TimeSpan.FromMinutes(1);

    public static DateTime CheckStart(DateTimeOffset? dayStart, TimeProvider clock)
    {
        var now = clock.GetUtcNow();
        if (dayStart is not { } start || start > now + ClockSkew || start < now - MaxLength - ClockSkew)
            throw new BadRequestException(ErrorMessages.LocalDayInvalid);
        return start.UtcDateTime;
    }

    public static DateTime CheckEnd(DateTimeOffset? dayEnd, TimeProvider clock)
    {
        if (dayEnd is not { } end || end > clock.GetUtcNow() + MaxLength + ClockSkew)
            throw new BadRequestException(ErrorMessages.LocalDayInvalid);
        return end.UtcDateTime;
    }
}
