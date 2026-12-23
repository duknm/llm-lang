// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, cho frontend ở origin khác gọi API (Cors:AllowedOrigins)

namespace Llm.Api.Cors;

/// <summary>Lets a frontend on another origin call the API. Off unless Cors:AllowedOrigins is set.</summary>
public static class FrontendCors
{
    // The longest time Chrome remembers a preflight answer.
    private static readonly TimeSpan PreflightMaxAge = TimeSpan.FromHours(2);

    public static IServiceCollection AddFrontendCors(this IServiceCollection services, IConfiguration config)
    {
        // Read here, not inside AddCors, so a bad value stops startup.
        var origins = ReadOrigins(config);

        // No AllowCredentials: the token travels in the Authorization header, not in a cookie.
        return services.AddCors(options => options.AddDefaultPolicy(policy => policy
            .WithOrigins(origins)
            .WithMethods("GET", "POST", "PUT", "DELETE")
            .WithHeaders("Authorization", "Content-Type")
            .SetPreflightMaxAge(PreflightMaxAge)));
    }

    /// <summary>
    /// Must run before the exception handler, status code pages and rate limiter: their responses need the CORS headers
    /// too, and a preflight must not count towards a rate limit.
    /// </summary>
    public static void UseFrontendCors(this WebApplication app)
    {
        if (ReadOrigins(app.Configuration).Length > 0)
            app.UseCors();
    }

    private static string[] ReadOrigins(IConfiguration config)
    {
        var value = config["Cors:AllowedOrigins"];
        return string.IsNullOrWhiteSpace(value)
            ? []
            : value.Split(',', StringSplitOptions.TrimEntries).Select(NormalizeOrigin).ToArray();
    }

    /// <summary>Browsers send a lower-case host without the default port, so the setting is brought to the same form.</summary>
    private static string NormalizeOrigin(string value)
    {
        if (!value.Contains('*')
            && Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
            && uri is { UserInfo: "", PathAndQuery: "/", Fragment: "" })
        {
            return uri.GetLeftPart(UriPartial.Authority);
        }

        throw new InvalidOperationException(
            $"Cors__AllowedOrigins has an invalid origin '{value}'. Use exact origins separated by commas, "
            + "e.g. https://app.example.com,https://www.example.com (http or https, no path, no '*'). "
            + "Remove the variable to turn CORS off.");
    }
}
