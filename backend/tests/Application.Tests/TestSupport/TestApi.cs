// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm SendWithTokenAsync, CreateToken; StartAsync nhận interceptor
// 2026-12-28: bỏ qua transaction của EF InMemory
// 2026-12-25: dùng JWT, ValidationFilter và cách ghi enum như Program.cs; rate limiter đứng sau authentication; thêm SendAsync, SeedAsync
// 2026-12-23: tạo file (chuyển từ AuthRateLimitingTests), thêm CORS và route báo lỗi 500

using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Llm.Api.Auth;
using Llm.Api.Controllers;
using Llm.Api.Cors;
using Llm.Api.ErrorHandling;
using Llm.Api.RateLimiting;
using Llm.Api.Validation;
using Llm.Application.Abstractions;
using Llm.Application.Auth;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Llm.Application.Tests.TestSupport;

public static class TestApi
{
    /// <summary>A request with this header has no client address.</summary>
    public const string NoAddressHeader = "X-Test-No-Address";

    /// <summary>GET here throws an unexpected exception.</summary>
    public const string CrashPath = "/api/test/crash";

    /// <summary>
    /// The real controllers, JWT login, CORS and rate limiting setup on Kestrel with a random port, in the same middleware order
    /// as Program.cs.
    /// </summary>
    public static async Task<WebApplication> StartAsync(string? forwardLimit = null, string? allowedOrigins = null, params IInterceptor[] interceptors)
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
        builder.Services.AddDbContext<AppDbContext>(options => options
            .UseInMemoryDatabase(dbName).ConfigureWarnings(TestDb.IgnoreTransactions).AddInterceptors(interceptors));
        builder.Services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        builder.Services.AddHttpContextAccessor();
        builder.Services.AddScoped<ICurrentUser, CurrentUser>();
        builder.Services.AddControllers(options => options.Filters.Add<ValidationFilter>())
            .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
            .AddApplicationPart(typeof(AuthController).Assembly);
        builder.Services.AddJwtAuthentication();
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
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();
        app.MapControllers();
        app.MapGet(CrashPath, string () => throw new InvalidOperationException("secret detail"));
        await app.StartAsync();
        return app;
    }

    /// <summary>Fills the database of the API with the demo data, then with what the test adds.</summary>
    public static async Task SeedAsync(WebApplication app, Func<AppDbContext, Task>? arrange = null)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await new DbSeeder(db, new PasswordHasher<User>(), NullLogger<DbSeeder>.Instance).SeedAsync(CancellationToken.None);
        if (arrange is not null)
            await arrange(db);
    }

    /// <summary>Sends a request as this user, with a real token; null is a guest.</summary>
    public static Task<HttpResponseMessage> SendAsync(
        WebApplication app, Guid? userId, HttpMethod method, string path, object? body = null) =>
        // The role in the token does not matter: the API reads the current one from the database.
        SendWithTokenAsync(app, userId is { } id ? CreateToken(app, new User { Id = id, DisplayName = "Test" }) : null, method, path, body);

    public static string CreateToken(WebApplication app, User user) =>
        app.Services.GetRequiredService<JwtTokenGenerator>().Create(user);

    /// <summary>Sends a request with this token; null is a guest.</summary>
    public static async Task<HttpResponseMessage> SendWithTokenAsync(
        WebApplication app, string? token, HttpMethod method, string path, object? body = null)
    {
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        using var request = new HttpRequestMessage(method, path);
        if (body is not null)
            request.Content = JsonContent.Create(body);
        if (token is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await client.SendAsync(request);
    }
}
