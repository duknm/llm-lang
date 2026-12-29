// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Json.Nodes;
using Llm.Api.RateLimiting;
using Llm.Application.Auth;
using Llm.Application.Common;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Llm.Application.Tests.Auth;

/// <summary>Resetting and changing passwords, and deleting accounts, over real HTTP with real tokens.</summary>
public class AccountApiTests
{
    private const string Me = "/api/auth/me";
    private const string MyPassword = "/api/users/me/password";
    private const string NewPassword = "New-secret-1234";
    private static readonly Guid Unknown = Guid.Parse("99999999-0000-0000-0000-000000000000");

    private static readonly Dictionary<string, (Guid Id, string Email, string Password)> People = new()
    {
        [Roles.Learner] = (SeedIds.Learner, "learner@example.com", "Learner@123"),
        [Roles.Author] = (SeedIds.Author, "author@example.com", "Author@123"),
        [Roles.Admin] = (SeedIds.Admin, "admin@example.com", "Admin@123"),
    };

    private static async Task<WebApplication> StartAsync(Func<AppDbContext, Task>? arrange = null)
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, arrange);
        return app;
    }

    private static async Task<string> ExpectAsync(int status, Task<HttpResponseMessage> request)
    {
        using var response = await request;
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(status == (int)response.StatusCode,
            $"{response.RequestMessage!.Method} {response.RequestMessage.RequestUri!.PathAndQuery}: {(int)response.StatusCode} {body}");
        return body;
    }

    private static async Task ExpectDetailAsync(int status, string detail, Task<HttpResponseMessage> request) =>
        Assert.Equal(detail, (string?)JsonNode.Parse(await ExpectAsync(status, request))!["detail"]);

    private static string UserPath(Guid id) => $"/api/admin/users/{id}";
    private static Task<HttpResponseMessage> ResetAsync(WebApplication app, Guid? caller, Guid id, string? password = NewPassword) =>
        TestApi.SendAsync(app, caller, HttpMethod.Put, $"{UserPath(id)}/password", new { password });
    private static Task<HttpResponseMessage> DeleteAsync(WebApplication app, Guid? caller, Guid id) =>
        TestApi.SendAsync(app, caller, HttpMethod.Delete, UserPath(id));
    private static Task<HttpResponseMessage> ChangeAsync(WebApplication app, string? token, string? currentPassword, string? newPassword) =>
        TestApi.SendWithTokenAsync(app, token, HttpMethod.Put, MyPassword, new { currentPassword, newPassword });
    private static Task<HttpResponseMessage> LoginAsync(WebApplication app, string email, string password) =>
        TestApi.SendAsync(app, null, HttpMethod.Post, "/api/auth/login", new { email, password });

    private static async Task<string> TokenOfAsync(Task<HttpResponseMessage> request) =>
        (string)JsonNode.Parse(await ExpectAsync(200, request))!["accessToken"]!;

    private static Task ExpectSessionAsync(WebApplication app, string token, bool works) =>
        ExpectAsync(works ? 200 : 401, TestApi.SendWithTokenAsync(app, token, HttpMethod.Get, Me));

    private static async Task<T> QueryAsync<T>(WebApplication app, Func<AppDbContext, Task<T>> query)
    {
        await using var scope = app.Services.CreateAsyncScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    /// <summary>A valid token whose session version is this, or missing when null: a token from before it existed.</summary>
    private static string TokenWith(Guid userId, object? sessionVersion)
    {
        var claims = new Dictionary<string, object> { ["role"] = "Learner", ["name"] = "Test" };
        if (sessionVersion is not null)
            claims[JwtTokenGenerator.SessionVersionClaim] = sessionVersion;
        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = "llm",
            Audience = "llm",
            Expires = DateTime.UtcNow.AddDays(1),
            Subject = new ClaimsIdentity([new Claim(JwtRegisteredClaimNames.Sub, userId.ToString())]),
            Claims = claims,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(new string('k', 32))), SecurityAlgorithms.HmacSha256),
        });
    }

    [Theory]
    [InlineData("GET", "")]
    [InlineData("PUT", "/{0}/role")]
    [InlineData("PUT", "/{0}/password")]
    [InlineData("DELETE", "/{0}")]
    public async Task AdminApi_IsForAdminsOnly(string method, string path)
    {
        await using var app = await StartAsync();
        var url = "/api/admin/users" + string.Format(path, SeedIds.Author2);
        object? body = path.EndsWith("role") ? new { role = "Learner" } : path.EndsWith("password") ? new { password = NewPassword } : null;
        Task<HttpResponseMessage> SendAsync(Guid? caller) => TestApi.SendAsync(app, caller, new HttpMethod(method), url, body);

        await ExpectAsync(401, SendAsync(null));
        await ExpectAsync(403, SendAsync(SeedIds.Learner));
        await ExpectAsync(403, SendAsync(SeedIds.Author));
        var target = await QueryAsync(app, db => db.Users.SingleAsync(u => u.Id == SeedIds.Author2));
        Assert.Equal((UserRole.Author, 0), (target.Role, target.SessionVersion));

        Assert.True((await SendAsync(SeedIds.Admin)).IsSuccessStatusCode);
    }

    [Fact]
    public async Task Reset_ReplacesThePassword_AndSignsOutEverywhere()
    {
        await using var app = await StartAsync();
        var (id, email, oldPassword) = People[Roles.Learner];
        var fromLogin = await TokenOfAsync(LoginAsync(app, email, oldPassword));
        var fromBefore = TokenWith(id, null);
        var ofSomeoneElse = await TokenOfAsync(LoginAsync(app, "author@example.com", "Author@123"));
        await ExpectSessionAsync(app, fromLogin, true);
        await ExpectSessionAsync(app, fromBefore, true);

        Assert.Empty(await ExpectAsync(204, ResetAsync(app, SeedIds.Admin, id)));

        await ExpectSessionAsync(app, fromLogin, false);
        await ExpectSessionAsync(app, fromBefore, false);
        await ExpectSessionAsync(app, ofSomeoneElse, true);
        await ExpectAsync(401, LoginAsync(app, email, oldPassword));
        var fresh = await TokenOfAsync(LoginAsync(app, email, NewPassword));
        await ExpectSessionAsync(app, fresh, true);

        // Again with the same password, as after a lost answer: it works, and signs out once more.
        await ExpectAsync(204, ResetAsync(app, SeedIds.Admin, id));
        await ExpectSessionAsync(app, fresh, false);
        await ExpectSessionAsync(app, await TokenOfAsync(LoginAsync(app, email, NewPassword)), true);
    }

    [Theory]
    [InlineData("abc")]
    [InlineData("")]
    [InlineData("-1")]
    [InlineData("1.0")]
    [InlineData("99999999999")]
    [InlineData(1)]
    public async Task Token_IsRefused_WhenItsSessionVersionIsWrongOrUnreadable(object version)
    {
        await using var app = await StartAsync();
        await ExpectSessionAsync(app, TokenWith(SeedIds.Learner, 0), true);
        await ExpectSessionAsync(app, TokenWith(SeedIds.Learner, version), false);
    }

    [Fact]
    public async Task Reset_IsRefused_ForAdminsAndUnknownAccounts()
    {
        var otherAdmin = new User { Email = "boss@example.com", DisplayName = "Boss", PasswordHash = "x", Role = UserRole.Admin };
        await using var app = await StartAsync(db =>
        {
            db.Users.Add(otherAdmin);
            return db.SaveChangesAsync();
        });

        await ExpectDetailAsync(403, ErrorMessages.AdminPasswordFixed, ResetAsync(app, SeedIds.Admin, SeedIds.Admin));
        await ExpectDetailAsync(403, ErrorMessages.AdminPasswordFixed, ResetAsync(app, SeedIds.Admin, otherAdmin.Id));
        await ExpectDetailAsync(404, ErrorMessages.UserNotFound, ResetAsync(app, SeedIds.Admin, Unknown));
        await ExpectAsync(200, LoginAsync(app, "admin@example.com", "Admin@123"));
    }

    [Theory]
    [InlineData(null, ErrorMessages.PasswordRequired)]
    [InlineData("      ", ErrorMessages.PasswordRequired)]
    [InlineData("zq9!x", ErrorMessages.PasswordTooShort)]
    [InlineData("long", ErrorMessages.PasswordTooLong)]
    public async Task NewPasswords_FollowTheRulesOfRegistration_AndAreNotRepeatedInTheAnswer(string? password, string message)
    {
        if (password == "long")
            password = new string('z', 101);
        await using var app = await StartAsync();

        var token = TokenWith(SeedIds.Learner, 0);
        foreach (var send in new Func<Task<HttpResponseMessage>>[]
                 {
                     () => ResetAsync(app, SeedIds.Admin, SeedIds.Learner, password),
                     () => ChangeAsync(app, token, "Learner@123", password),
                     () => TestApi.SendWithTokenAsync(app, token, HttpMethod.Post, "/api/auth/register", new { email = "new@example.com", password = password ?? "" }),
                 })
        {
            var body = await ExpectAsync(400, send());
            Assert.Equal(message, (string?)JsonNode.Parse(body)!["detail"]);
            if (!string.IsNullOrWhiteSpace(password))
                Assert.DoesNotContain(password, body);
        }
        await ExpectSessionAsync(app, token, true);
    }

    [Fact]
    public async Task ChangingARole_DoesNotSignOut()
    {
        await using var app = await StartAsync();
        var token = await TokenOfAsync(LoginAsync(app, "learner@example.com", "Learner@123"));

        await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Admin, HttpMethod.Put, $"{UserPath(SeedIds.Learner)}/role", new { role = "Author" }));

        await ExpectSessionAsync(app, token, true);
    }

    [Fact]
    public async Task Delete_EndsTheSession_AndASecondOneFindsNothing()
    {
        await using var app = await StartAsync();
        var (id, email, password) = People[Roles.Learner];
        var token = await TokenOfAsync(LoginAsync(app, email, password));

        Assert.Empty(await ExpectAsync(204, DeleteAsync(app, SeedIds.Admin, id)));

        await ExpectSessionAsync(app, token, false);
        await ExpectAsync(401, ChangeAsync(app, token, password, NewPassword));
        await ExpectAsync(401, LoginAsync(app, email, password));
        await ExpectDetailAsync(404, ErrorMessages.UserNotFound, DeleteAsync(app, SeedIds.Admin, id));
        await ExpectDetailAsync(404, ErrorMessages.UserNotFound, ResetAsync(app, SeedIds.Admin, id));
        await ExpectDetailAsync(403, ErrorMessages.AdminNotDeletable, DeleteAsync(app, SeedIds.Admin, SeedIds.Admin));
        await ExpectAsync(200, LoginAsync(app, "admin@example.com", "Admin@123"));
    }

    [Fact]
    public async Task List_CountsTheCoursesOfEachUser_AndOnlyTheListDoes()
    {
        await using var app = await StartAsync();
        var expected = await QueryAsync(app, async db =>
            (await db.Courses.Select(c => c.OwnerId).ToListAsync()).CountBy(id => id).ToDictionary());
        // Still theirs without the role.
        await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Admin, HttpMethod.Put, $"{UserPath(SeedIds.Author)}/role", new { role = "Learner" }));

        var users = JsonNode.Parse(await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Admin, HttpMethod.Get, "/api/admin/users")))!.AsArray();

        Assert.True(expected[SeedIds.Author] > 0);
        Assert.All(users, u => Assert.Equal(expected.GetValueOrDefault((Guid)u!["id"]!), (int)u["courseCount"]!));
        Assert.Equal(0, (int)users.Single(u => (Guid)u!["id"]! == SeedIds.Learner)!["courseCount"]!);
        Assert.DoesNotContain("courseCount", await ExpectAsync(200, LoginAsync(app, "author@example.com", "Author@123")));
        Assert.DoesNotContain("courseCount", await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Get, Me)));
    }

    [Theory]
    [InlineData(Roles.Learner)]
    [InlineData(Roles.Author)]
    [InlineData(Roles.Admin)]
    public async Task ChangingOnesPassword_KeepsOnlyTheSessionWithTheNewToken(string role)
    {
        await using var app = await StartAsync();
        var (id, email, oldPassword) = People[role];
        var here = await TokenOfAsync(LoginAsync(app, email, oldPassword));
        var elsewhere = await TokenOfAsync(LoginAsync(app, email, oldPassword));

        var answer = JsonNode.Parse(await ExpectAsync(200, ChangeAsync(app, here, oldPassword, NewPassword)))!;

        Assert.Equal((id, role), ((Guid)answer["user"]!["id"]!, (string)answer["user"]!["role"]!));
        Assert.NotNull(answer["user"]!["wordForms"]);
        await ExpectSessionAsync(app, (string)answer["accessToken"]!, true);
        await ExpectSessionAsync(app, here, false);
        await ExpectSessionAsync(app, elsewhere, false);
        await ExpectAsync(401, LoginAsync(app, email, oldPassword));
        await ExpectAsync(200, LoginAsync(app, email, NewPassword));
    }

    [Fact]
    public async Task ChangingOnesPassword_IsRefusedWith400_NeverWith401_WhileLoggedIn()
    {
        await using var app = await StartAsync();
        var learner = TokenWith(SeedIds.Learner, 0);
        var admin = TokenWith(SeedIds.Admin, 0);

        await ExpectAsync(401, ChangeAsync(app, null, "Learner@123", NewPassword));
        await ExpectDetailAsync(400, ErrorMessages.CurrentPasswordRequired, ChangeAsync(app, learner, null, NewPassword));
        await ExpectDetailAsync(400, ErrorMessages.CurrentPasswordWrong, ChangeAsync(app, learner, "wrong-password", NewPassword));
        await ExpectDetailAsync(400, ErrorMessages.NewPasswordSame, ChangeAsync(app, learner, "Learner@123", "Learner@123"));
        // Eleven characters: enough for anyone but an Admin.
        await ExpectDetailAsync(400, "Mật khẩu của Quản trị viên phải có tối thiểu 12 ký tự.", ChangeAsync(app, admin, "Admin@123", "12345678901"));

        await ExpectSessionAsync(app, learner, true);
        await ExpectSessionAsync(app, admin, true);
        await ExpectAsync(200, ChangeAsync(app, learner, "Learner@123", "12345678901"));
        await ExpectAsync(200, ChangeAsync(app, admin, "Admin@123", "123456789012"));
    }

    [Fact]
    public async Task ChangingOnesPassword_IsLimitedPerAccount()
    {
        await using var app = await StartAsync();
        var learner = TokenWith(SeedIds.Learner, 0);
        for (var i = 0; i < AuthRateLimiting.ChangePasswordLimit; i++)
            await ExpectAsync(400, ChangeAsync(app, learner, $"guess-{i}", NewPassword));

        await ExpectDetailAsync(429, ErrorMessages.TooManyRequests, ChangeAsync(app, learner, "Learner@123", NewPassword));

        await ExpectSessionAsync(app, learner, true);
        await ExpectAsync(200, ChangeAsync(app, TokenWith(SeedIds.Author, 0), "Author@123", NewPassword));
        // Not the same count as the one for invite codes.
        await ExpectAsync(404, TestApi.SendWithTokenAsync(app, learner, HttpMethod.Post, "/api/courses/join", new { code = "ABCDE23456" }));
    }

    [Theory]
    [InlineData(true, 401)]
    [InlineData(false, 500)]
    public async Task ARequestThatCannotSave_IsNotLoggedIn_OnlyWhenItsAccountWasDeletedMeanwhile(bool isDeleted, int status)
    {
        var failure = new FailedSave();
        await using var app = await TestApi.StartAsync(interceptors: failure);
        await TestApi.SeedAsync(app);
        failure.Meanwhile = async () =>
        {
            if (isDeleted)
                await ExpectAsync(204, DeleteAsync(app, SeedIds.Admin, SeedIds.Learner));
        };
        var course = await QueryAsync(app, db => db.Courses.Where(c => c.Status == CourseStatus.Published).Select(c => c.Slug).FirstAsync());

        await ExpectAsync(status, TestApi.SendAsync(app, SeedIds.Learner, HttpMethod.Post, $"/api/courses/{course}/enroll"));

        Assert.Null(failure.Meanwhile);
    }

    /// <summary>Once, when set: runs it and fails the save, as the foreign key to the user does in PostgreSQL.</summary>
    private sealed class FailedSave : SaveChangesInterceptor
    {
        public Func<Task>? Meanwhile { get; set; }

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken ct = default)
        {
            if (Meanwhile is not { } meanwhile)
                return result;
            Meanwhile = null;
            await meanwhile();
            throw AccountRaceTests.ForeignKeyError();
        }
    }
}
