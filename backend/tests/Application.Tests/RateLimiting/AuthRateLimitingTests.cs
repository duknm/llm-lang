// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm ca Proxy:ForwardLimit sai và mặc định
// 2026-12-23: tạo file, kiểm tra giới hạn đăng nhập / đăng ký qua HTTP thật (Kestrel, cổng ngẫu nhiên)

using System.Net;
using System.Net.Http.Json;
using Llm.Api.Controllers;
using Llm.Api.ErrorHandling;
using Llm.Api.RateLimiting;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Tests.TestSupport;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Llm.Application.Tests.RateLimiting;

public class AuthRateLimitingTests
{
    private const string NoAddressHeader = "X-Test-No-Address";

    /// <summary>The real AuthController and rate limiting setup, in the same middleware order as Program.cs.</summary>
    private static async Task<WebApplication> StartApiAsync(string? forwardLimit = null)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Secret"] = new string('k', 32),
            ["Proxy:ForwardLimit"] = forwardLimit,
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

        var app = builder.Build();
        app.UseForwardedHeaders();
        app.Use((context, next) =>
        {
            if (context.Request.Headers.ContainsKey(NoAddressHeader))
                context.Connection.RemoteIpAddress = null;
            return next(context);
        });
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        app.UseRateLimiter();
        app.MapControllers();
        await app.StartAsync();
        return app;
    }

    private static async Task<HttpResponseMessage> PostAsync(
        WebApplication app, string action, string? forwardedFor, bool noAddress = false)
    {
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/auth/{action}")
        {
            Content = JsonContent.Create(new { email = $"{Guid.NewGuid():N}@example.com", password = "wrong-password" }),
        };
        if (forwardedFor is not null)
            request.Headers.Add("X-Forwarded-For", forwardedFor);
        if (noAddress)
            request.Headers.Add(NoAddressHeader, "1");
        return await client.SendAsync(request);
    }

    [Theory]
    [InlineData("login", AuthRateLimiting.LoginLimit, HttpStatusCode.Unauthorized)]
    [InlineData("register", AuthRateLimiting.RegisterLimit, HttpStatusCode.Created)]
    public async Task Auth_Returns429WithVietnameseProblemDetails_WhenLimitExceeded(
        string action, int limit, HttpStatusCode allowedStatus)
    {
        await using var app = await StartApiAsync();

        for (var i = 0; i < limit; i++)
            Assert.Equal(allowedStatus, (await PostAsync(app, action, "203.0.113.1")).StatusCode);

        var rejected = await PostAsync(app, action, "203.0.113.1");
        Assert.Equal(HttpStatusCode.TooManyRequests, rejected.StatusCode);
        Assert.Equal("application/problem+json", rejected.Content.Headers.ContentType?.MediaType);
        var problem = await rejected.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(429, problem!.Status);
        Assert.Equal(ErrorMessages.TooManyRequests, problem.Detail);

        Assert.Equal(allowedStatus, (await PostAsync(app, action, "203.0.113.2")).StatusCode);
    }

    [Fact]
    public async Task Login_IgnoresForwardedAddressesSentByTheClient()
    {
        await using var app = await StartApiAsync();

        // The proxy appends the real address on the right; everything before it came from the client.
        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            await PostAsync(app, "login", $"198.51.100.{i}, 203.0.113.1");

        Assert.Equal(HttpStatusCode.TooManyRequests,
            (await PostAsync(app, "login", "198.51.100.200, 203.0.113.1")).StatusCode);
    }

    [Fact]
    public async Task Login_UsesConfiguredForwardLimit()
    {
        await using var app = await StartApiAsync(forwardLimit: "2");

        // Two proxies: the client is second from the right, the last entry is the inner proxy.
        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            await PostAsync(app, "login", "203.0.113.1, 10.0.0.1");

        Assert.Equal(HttpStatusCode.TooManyRequests, (await PostAsync(app, "login", "203.0.113.1, 10.0.0.1")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(app, "login", "203.0.113.2, 10.0.0.1")).StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("1.5")]
    [InlineData("abc")]
    public void AddAuthRateLimiting_Throws_WhenForwardLimitInvalid(string value)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Proxy:ForwardLimit"] = value }).Build();

        var error = Assert.Throws<InvalidOperationException>(() => new ServiceCollection().AddAuthRateLimiting(config));
        Assert.Contains("Proxy__ForwardLimit", error.Message);
    }

    [Fact]
    public void AddAuthRateLimiting_DefaultsForwardLimitToOne_WhenNotSet()
    {
        using var services = new ServiceCollection()
            .AddAuthRateLimiting(new ConfigurationBuilder().Build())
            .BuildServiceProvider();

        Assert.Equal(1, services.GetRequiredService<IOptions<ForwardedHeadersOptions>>().Value.ForwardLimit);
    }

    [Fact]
    public async Task Login_CountsOneIPv6NetworkAsOneClient()
    {
        await using var app = await StartApiAsync();

        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            await PostAsync(app, "login", $"2001:db8:0:1::{i + 1}");

        Assert.Equal(HttpStatusCode.TooManyRequests, (await PostAsync(app, "login", "2001:db8:0:1::ffff")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(app, "login", "2001:db8:0:2::1")).StatusCode);
    }

    [Fact]
    public async Task Login_LimitsRequestsWithoutAddressInOneSharedBucket()
    {
        await using var app = await StartApiAsync();

        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(app, "login", $"203.0.113.{i}", noAddress: true)).StatusCode);

        Assert.Equal(HttpStatusCode.TooManyRequests,
            (await PostAsync(app, "login", "203.0.113.99", noAddress: true)).StatusCode);
    }
}
