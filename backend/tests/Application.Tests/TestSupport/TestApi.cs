// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file (chuyển từ AuthRateLimitingTests), thêm CORS và route báo lỗi 500

using Llm.Api.Controllers;
using Llm.Api.Cors;
using Llm.Api.ErrorHandling;
using Llm.Api.RateLimiting;
using Llm.Application.Abstractions;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Llm.Application.Tests.TestSupport;

public static class TestApi
{
    /// <summary>A request with this header has no client address.</summary>
    public const string NoAddressHeader = "X-Test-No-Address";

    /// <summary>GET here throws an unexpected exception.</summary>
    public const string CrashPath = "/api/test/crash";

    /// <summary>
    /// The real AuthController, CORS and rate limiting setup on Kestrel with a random port, in the same middleware order
    /// as Program.cs.
    /// </summary>
    public static async Task<WebApplication> StartAsync(string? forwardLimit = null, string? allowedOrigins = null)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Secret"] = new string('k', 32),
            ["Proxy:ForwardLimit"] = forwardLimit,
            ["Cors:AllowedOrigins"] = allowedOrigins,
        });

        var dbName = Guid.NewGuid().ToString();
        builder.Services.AddApplication(builder.Configuration);
        builder.Services.AddDbContext<AppDbContext>(options => options.UseInMemoryDatabase(dbName));
        builder.Services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        builder.Services.AddScoped<ICurrentUser>(_ => FakeCurrentUser.Guest);
        builder.Services.AddControllers().AddApplicationPart(typeof(AuthController).Assembly);
        builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
        builder.Services.AddApiProblemDetails();
        builder.Services.AddAuthRateLimiting(builder.Configuration);
        builder.Services.AddFrontendCors(builder.Configuration);

        var app = builder.Build();
        app.UseForwardedHeaders();
        app.Use((context, next) =>
        {
            if (context.Request.Headers.ContainsKey(NoAddressHeader))
                context.Connection.RemoteIpAddress = null;
            return next(context);
        });
        app.UseFrontendCors();
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        app.UseRateLimiter();
        app.MapControllers();
        app.MapGet(CrashPath, string () => throw new InvalidOperationException("secret detail"));
        await app.StartAsync();
        return app;
    }
}
