// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm giới hạn tự đổi mật khẩu theo tài khoản
// 2026-12-25: thêm giới hạn nhập mã mời theo tài khoản
// 2026-12-23: dừng khởi động khi Proxy:ForwardLimit không phải số nguyên >= 1
// 2026-12-23: tạo file, giới hạn đăng nhập / đăng ký theo IP và lấy IP thật sau proxy

using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Llm.Api.RateLimiting;

/// <summary>
/// Limits for login and register per IP. Per account: joining a course, so that nobody can guess invite codes, and changing
/// one's password, so that nobody can guess it on a device that was left open.
/// Counters live in memory, so they are per instance.
/// </summary>
public static class AuthRateLimiting
{
    public const string LoginPolicy = "auth-login";
    public const string RegisterPolicy = "auth-register";
    public const string JoinPolicy = "course-join";
    public const string ChangePasswordPolicy = "auth-change-password";
    public const int LoginLimit = 10;
    public const int RegisterLimit = 5;
    public const int JoinLimit = 10;
    public const int ChangePasswordLimit = 10;

    public static IServiceCollection AddAuthRateLimiting(this IServiceCollection services, IConfiguration config)
    {
        // Read here, not inside Configure, so a bad value stops startup.
        var forwardLimit = ReadForwardLimit(config);

        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;

            // Entries are read from the right, where the proxy appends the address it saw. Anything a client
            // sends stays further left and is ignored, as long as the limit is not above the real proxy count.
            options.ForwardLimit = forwardLimit;

            // The host's proxies have no fixed addresses. Only safe while the API is reachable solely through them.
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();
        });

        return services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(LoginPolicy, context => PerClient(context, LoginLimit, TimeSpan.FromMinutes(1)));
            options.AddPolicy(RegisterPolicy, context => PerClient(context, RegisterLimit, TimeSpan.FromHours(1)));
            options.AddPolicy(JoinPolicy, context => PerAccount(context, JoinLimit, TimeSpan.FromMinutes(10)));
            options.AddPolicy(ChangePasswordPolicy, context => PerAccount(context, ChangePasswordLimit, TimeSpan.FromMinutes(10)));
        });
    }

    private static int ReadForwardLimit(IConfiguration config)
    {
        var value = config["Proxy:ForwardLimit"];
        if (value is null)
            return 1;

        return int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var limit) && limit >= 1
            ? limit
            : throw new InvalidOperationException(
                "Proxy__ForwardLimit must be a whole number of 1 or more. Remove the variable to use the default (1).");
    }

    private static RateLimitPartition<string> PerClient(HttpContext context, int limit, TimeSpan window) =>
        FixedWindow(ClientKey(context.Connection.RemoteIpAddress), limit, window);

    /// <summary>Needs UseAuthentication before UseRateLimiter. Without a login there is nothing to count: [Authorize] answers 401.</summary>
    private static RateLimitPartition<string> PerAccount(HttpContext context, int limit, TimeSpan window) =>
        context.User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value is { } userId
            ? FixedWindow(userId, limit, window)
            : RateLimitPartition.GetNoLimiter(string.Empty);

    private static RateLimitPartition<string> FixedWindow(string key, int limit, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(
            key, _ => new FixedWindowRateLimiterOptions { PermitLimit = limit, Window = window });

    private static string ClientKey(IPAddress? address)
    {
        // Requests without an address share one bucket; they are never exempt.
        if (address is null)
            return "unknown";

        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();

        // One IPv6 client usually controls a whole /64 and can rotate addresses inside it.
        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? Convert.ToHexString(address.GetAddressBytes(), 0, 8)
            : address.ToString();
    }
}
