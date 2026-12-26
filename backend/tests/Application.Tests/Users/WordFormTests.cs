// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm test GET /api/languages trả đủ và đúng từng trường
// 2026-12-26: tạo file

using System.Net;
using System.Text.Json.Nodes;
using Llm.Application.Common;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;
using Llm.Application.Users;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Llm.Application.Tests.Users;

/// <summary>Which written form a user chose, mostly over real HTTP.</summary>
public class WordFormTests
{
    private const string ChinesePath = "/api/users/me/word-forms/zh";
    private const string ProfilePath = "/api/users/me/profile";
    private const string MePath = "/api/auth/me";

    /// <summary>Chinese has two written forms, English one, and a third language with two is switched off.</summary>
    private static async Task<WebApplication> StartAsync()
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            await TestDb.AddLanguageAsync(db);
            db.Languages.Add(new Language { Code = "en", Name = "Tiếng Anh", TextName = "Only one name" });
            db.Languages.Add(new Language { Code = "off", Name = "Off", TextName = "A", TextAltName = "B", IsActive = false });
            await db.SaveChangesAsync();
        });
        return app;
    }

    private static async Task<JsonNode> ReadAsync(HttpResponseMessage response, HttpStatusCode expected = HttpStatusCode.OK)
    {
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected, $"{response.StatusCode}: {text}");
        return JsonNode.Parse(text)!;
    }

    private static async Task<JsonNode> GetAsync(WebApplication app, Guid userId, string path) =>
        await ReadAsync(await TestApi.SendAsync(app, userId, HttpMethod.Get, path));

    private static Task<HttpResponseMessage> PutAsync(WebApplication app, Guid? userId, string path, object? form) =>
        TestApi.SendAsync(app, userId, HttpMethod.Put, path, new { form });

    [Fact]
    public async Task NothingChosen_IsAnEmptyList()
    {
        await using var app = await StartAsync();

        Assert.Equal("{}", (await GetAsync(app, SeedIds.Learner, MePath))["wordForms"]!.ToJsonString());
        Assert.Equal("{}", (await GetAsync(app, SeedIds.Learner, ProfilePath))["user"]!["wordForms"]!.ToJsonString());
    }

    [Fact]
    public async Task Choice_IsSaved_Replaced_AndOnlyTheCallersOwn()
    {
        await using var app = await StartAsync();

        foreach (var form in new[] { "TextAlt", "Text", "Both" })
        {
            var expected = $$"""{"zh":"{{form}}"}""";
            var saved = await ReadAsync(await PutAsync(app, SeedIds.Learner, ChinesePath, form));
            Assert.Equal(SeedIds.Learner.ToString(), (string?)saved["id"]);
            Assert.Equal(expected, saved["wordForms"]!.ToJsonString());
            Assert.Equal(expected, (await GetAsync(app, SeedIds.Learner, MePath))["wordForms"]!.ToJsonString());
            Assert.Equal(expected, (await GetAsync(app, SeedIds.Learner, ProfilePath))["user"]!["wordForms"]!.ToJsonString());
        }

        await ReadAsync(await PutAsync(app, SeedIds.Author, ChinesePath, "TextAlt"));
        Assert.Equal("""{"zh":"Both"}""", (await GetAsync(app, SeedIds.Learner, MePath))["wordForms"]!.ToJsonString());
        Assert.Equal("""{"zh":"TextAlt"}""", (await GetAsync(app, SeedIds.Author, MePath))["wordForms"]!.ToJsonString());

        await using var scope = app.Services.CreateAsyncScope();
        Assert.Equal(2, await scope.ServiceProvider.GetRequiredService<AppDbContext>().UserWordForms.CountAsync());
    }

    [Fact]
    public async Task RegisterAndLogin_ReturnTheChoice()
    {
        await using var app = await StartAsync();
        var account = new { email = "forms@example.com", password = "secret123", displayName = "Forms" };

        var registered = await ReadAsync(
            await TestApi.SendAsync(app, null, HttpMethod.Post, "/api/auth/register", account), HttpStatusCode.Created);
        Assert.Equal("{}", registered["user"]!["wordForms"]!.ToJsonString());

        await ReadAsync(await PutAsync(app, Guid.Parse((string)registered["user"]!["id"]!), ChinesePath, "TextAlt"));
        var loggedIn = await ReadAsync(await TestApi.SendAsync(app, null, HttpMethod.Post, "/api/auth/login", account));
        Assert.Equal("""{"zh":"TextAlt"}""", loggedIn["user"]!["wordForms"]!.ToJsonString());
    }

    [Fact]
    public async Task AdminApi_DoesNotShowTheChoicesOfOthers()
    {
        await using var app = await StartAsync();
        await ReadAsync(await PutAsync(app, SeedIds.Learner, ChinesePath, "TextAlt"));

        var users = (await GetAsync(app, SeedIds.Admin, "/api/admin/users")).AsArray();
        Assert.All(users, user => Assert.Null(user!["wordForms"]));
        var updated = await ReadAsync(await TestApi.SendAsync(
            app, SeedIds.Admin, HttpMethod.Put, $"/api/admin/users/{SeedIds.Learner}/role", new { role = "Author" }));
        Assert.Null(updated["wordForms"]);
    }

    [Theory]
    [InlineData("zh", "traditional", HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("zh", "textalt", HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("zh", "1", HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("zh", "Text, TextAlt", HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("zh", "", HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("zh", null, HttpStatusCode.BadRequest, ErrorMessages.WordFormInvalid)]
    [InlineData("en", "Text", HttpStatusCode.BadRequest, ErrorMessages.WordFormUnavailable)]
    [InlineData("xx", "Text", HttpStatusCode.NotFound, ErrorMessages.WordFormLanguageNotFound)]
    [InlineData("off", "Text", HttpStatusCode.NotFound, ErrorMessages.WordFormLanguageNotFound)]
    public async Task WrongRequests_AreRejectedInVietnamese(string language, string? form, HttpStatusCode status, string message)
    {
        await using var app = await StartAsync();

        var problem = await ReadAsync(await PutAsync(app, SeedIds.Learner, $"/api/users/me/word-forms/{language}", form), status);

        Assert.Equal(message, (string?)problem["detail"]);
        Assert.Equal("{}", (await GetAsync(app, SeedIds.Learner, MePath))["wordForms"]!.ToJsonString());
    }

    /// <summary>Every value differs, so a field that is left out or swapped with another one shows.</summary>
    [Fact]
    public async Task Languages_ReturnEveryFieldInItsPlace()
    {
        await using var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            db.Languages.Add(new Language
            {
                Code = "two", Name = "Two forms", NativeName = "Native two", Direction = "rtl", FontFamily = "Font", TtsLocale = "tt-TT",
                TextName = "Main", TextAltName = "Second", TextAltLang = "two-Alt", TextAltFontFamily = "Font alt",
            });
            db.Languages.Add(new Language
            {
                Code = "one", Name = "One form", NativeName = "Native one", Direction = "ltr", FontFamily = "Font one", TtsLocale = "oo-OO",
            });
            await db.SaveChangesAsync();
        });

        var languages = (await GetAsync(app, SeedIds.Learner, "/api/languages")).AsArray();

        Assert.Equal(2, languages.Count);
        string Json(string code) => languages.Single(l => (string?)l!["code"] == code)!.ToJsonString();
        Assert.Equal(
            """{"code":"two","name":"Two forms","nativeName":"Native two","direction":"rtl","fontFamily":"Font","ttsLocale":"tt-TT","textName":"Main","textAltName":"Second","textAltLang":"two-Alt","textAltFontFamily":"Font alt"}""",
            Json("two"));
        Assert.Equal(
            """{"code":"one","name":"One form","nativeName":"Native one","direction":"ltr","fontFamily":"Font one","ttsLocale":"oo-OO","textName":null,"textAltName":null,"textAltLang":null,"textAltFontFamily":null}""",
            Json("one"));
    }

    [Fact]
    public async Task Guest_IsRejected()
    {
        await using var app = await StartAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, (await PutAsync(app, null, ChinesePath, "Text")).StatusCode);
    }

    /// <summary>The in-memory database has no unique index, so the interceptor reports what PostgreSQL would.</summary>
    [Fact]
    public async Task FirstSave_WritesOverTheRowOfAConcurrentRequest()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var languageId = (await TestDb.AddLanguageAsync(other)).Id;
        await using var db = new AppDbContext(options.AddInterceptors(new BeforeFirstSave(async () =>
        {
            other.UserWordForms.Add(new UserWordForm { UserId = SeedIds.Learner, LanguageId = languageId, Form = WordForm.Text });
            await other.SaveChangesAsync();
            throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.UniqueViolation));
        })).Options, TimeProvider.System);
        var user = FakeCurrentUser.Learner;

        var saved = await new UserProfileService(db, user, new CourseService(db, user))
            .SetWordFormAsync("zh", new("TextAlt"), CancellationToken.None);

        Assert.Equal(WordForm.TextAlt, saved.WordForms!["zh"]);
        Assert.Equal(WordForm.TextAlt, (await other.UserWordForms.AsNoTracking().SingleAsync()).Form);
    }

    [Fact]
    public async Task FirstSave_StillFails_WhenNobodyElseSaved()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using (var arrange = new AppDbContext(options.Options, TimeProvider.System))
            await TestDb.AddLanguageAsync(arrange);
        await using var db = new AppDbContext(
            options.AddInterceptors(new BeforeFirstSave(() => throw new DbUpdateException("save failed"))).Options, TimeProvider.System);
        var user = FakeCurrentUser.Learner;

        await Assert.ThrowsAsync<DbUpdateException>(() => new UserProfileService(db, user, new CourseService(db, user))
            .SetWordFormAsync("zh", new("TextAlt"), CancellationToken.None));
    }
}
