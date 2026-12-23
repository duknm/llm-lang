// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file, kiểm tra CORS qua HTTP thật (Kestrel, cổng ngẫu nhiên)

using System.Net;
using System.Net.Http.Json;
using Llm.Api.Cors;
using Llm.Api.RateLimiting;
using Llm.Application.Tests.TestSupport;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Llm.Application.Tests.Cors;

public class FrontendCorsTests
{
    private const string Frontend = "https://app.example.com";
    private const string OtherSite = "https://evil.example.com";

    private static async Task<HttpResponseMessage> SendAsync(
        WebApplication app, HttpMethod method, string path, string origin, object? body = null, string? preflightMethod = null)
    {
        using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Add("Origin", origin);
        if (body is not null)
            request.Content = JsonContent.Create(body);
        if (preflightMethod is not null)
        {
            request.Headers.Add("Access-Control-Request-Method", preflightMethod);
            request.Headers.Add("Access-Control-Request-Headers", "authorization,content-type");
        }

        return await client.SendAsync(request);
    }

    private static Task<HttpResponseMessage> PreflightAsync(WebApplication app, string origin, string method = "POST") =>
        SendAsync(app, HttpMethod.Options, "/api/auth/login", origin, preflightMethod: method);

    private static Task<HttpResponseMessage> LoginAsync(WebApplication app, string origin) =>
        SendAsync(app, HttpMethod.Post, "/api/auth/login", origin, new { email = "nobody@example.com", password = "wrong-password" });

    private static string? Header(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values) ? string.Join(",", values) : null;

    private static string? AllowedOrigin(HttpResponseMessage response) => Header(response, "Access-Control-Allow-Origin");

    [Fact]
    public async Task ErrorResponses_CarryCorsHeaders_OnlyForTheAllowedOrigin()
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: Frontend);
        var account = new { email = "a@example.com", password = "long-enough-password", displayName = "A" };

        foreach (var (origin, expected) in new[] { (Frontend, Frontend), (OtherSite, null) })
        {
            async Task CheckAsync(HttpStatusCode status, Task<HttpResponseMessage> request)
            {
                using var response = await request;
                Assert.Equal(status, response.StatusCode);
                Assert.Equal(expected, AllowedOrigin(response));
                Assert.Null(Header(response, "Access-Control-Allow-Credentials"));
            }

            await CheckAsync(origin == Frontend ? HttpStatusCode.Created : HttpStatusCode.Conflict,
                SendAsync(app, HttpMethod.Post, "/api/auth/register", origin, account));
            await CheckAsync(HttpStatusCode.Conflict, SendAsync(app, HttpMethod.Post, "/api/auth/register", origin, account));
            await CheckAsync(HttpStatusCode.NotFound, SendAsync(app, HttpMethod.Get, "/api/no-such-route", origin));
            await CheckAsync(HttpStatusCode.InternalServerError, SendAsync(app, HttpMethod.Get, TestApi.CrashPath, origin));
        }

        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
        {
            using var unauthorized = await LoginAsync(app, Frontend);
            Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
            Assert.Equal(Frontend, AllowedOrigin(unauthorized));
        }

        using var limited = await LoginAsync(app, Frontend);
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.Equal(Frontend, AllowedOrigin(limited));
        using var limitedElsewhere = await LoginAsync(app, OtherSite);
        Assert.Equal(HttpStatusCode.TooManyRequests, limitedElsewhere.StatusCode);
        Assert.Null(AllowedOrigin(limitedElsewhere));
    }

    [Theory]
    [InlineData("GET")]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task Preflight_AllowsWhatTheFrontendUses(string method)
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: Frontend);

        using var response = await PreflightAsync(app, Frontend, method);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(Frontend, AllowedOrigin(response));
        Assert.Contains(method, Header(response, "Access-Control-Allow-Methods"));
        Assert.Equal("Authorization,Content-Type", Header(response, "Access-Control-Allow-Headers"));
        Assert.Equal("7200", Header(response, "Access-Control-Max-Age"));
        Assert.Null(Header(response, "Access-Control-Allow-Credentials"));
    }

    [Theory]
    [InlineData(OtherSite)]
    [InlineData("http://app.example.com")]
    [InlineData("https://app.example.com:8443")]
    [InlineData("https://preview.app.example.com")]
    public async Task Preflight_GivesNothingToAnotherOrigin(string origin)
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: Frontend);

        using var response = await PreflightAsync(app, origin);

        Assert.Null(AllowedOrigin(response));
    }

    [Fact]
    public async Task Preflight_DoesNotCountTowardsTheRateLimit()
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: Frontend);

        for (var i = 0; i < AuthRateLimiting.LoginLimit * 2; i++)
            (await PreflightAsync(app, Frontend)).Dispose();

        using var login = await LoginAsync(app, Frontend);
        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task Cors_IsOff_WhenNotConfigured(string? value)
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: value);

        using var preflight = await PreflightAsync(app, Frontend);
        using var login = await LoginAsync(app, Frontend);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, preflight.StatusCode);
        Assert.Null(AllowedOrigin(preflight));
        Assert.Null(AllowedOrigin(login));
    }

    [Theory]
    [InlineData("https://app.example.com/")]
    [InlineData("https://App.Example.com")]
    [InlineData("HTTPS://APP.EXAMPLE.COM:443/")]
    [InlineData("http://localhost:5173 , https://app.example.com")]
    public async Task AllowedOrigins_AreNormalizedToWhatBrowsersSend(string value)
    {
        await using var app = await TestApi.StartAsync(allowedOrigins: value);

        using var response = await PreflightAsync(app, Frontend);

        Assert.Equal(Frontend, AllowedOrigin(response));
    }

    [Theory]
    [InlineData("*")]
    [InlineData("https://*.example.com")]
    [InlineData("app.example.com")]
    [InlineData("localhost:5173")]
    [InlineData("ftp://app.example.com")]
    [InlineData("https://")]
    [InlineData("https://app.example.com/login")]
    [InlineData("https://app.example.com?x=1")]
    [InlineData("https://app.example.com#x")]
    [InlineData("https://user@app.example.com")]
    [InlineData("https://app.example.com,")]
    [InlineData("https://app.example.com,,https://www.example.com")]
    [InlineData("https://app.example.com https://www.example.com")]
    public void AddFrontendCors_Throws_WhenAnOriginIsInvalid(string value)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Cors:AllowedOrigins"] = value }).Build();

        var error = Assert.Throws<InvalidOperationException>(() => new ServiceCollection().AddFrontendCors(config));
        Assert.Contains("Cors__AllowedOrigins", error.Message);
    }
}
