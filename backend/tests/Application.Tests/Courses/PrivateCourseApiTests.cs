// LỊCH SỬ THAY ĐỔI
// 2026-12-30: khóa không gắn ngôn ngữ
// 2026-12-25: tạo file

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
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
using Microsoft.Extensions.DependencyInjection;

namespace Llm.Application.Tests.Courses;

/// <summary>Who gets to see a course, over real HTTP. Uses the C++ course of the seed data, owned by Author.</summary>
public class PrivateCourseApiTests
{
    private const string Code = "ABCDE23456";
    private const string Slug = SeedIds.CppCourseSlug;
    private static readonly Guid Stranger = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Removed = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly string CoursePath = $"/api/manage/courses/{SeedIds.CppCourse}";
    private static readonly string LessonPath = $"/api/lessons/{SeedIds.CppLesson1}";

    private static readonly Dictionary<string, Guid?> Viewers = new()
    {
        ["guest"] = null,
        ["stranger"] = Stranger,
        ["enrolled"] = SeedIds.Learner,
        ["removed"] = Removed,
        ["owner"] = SeedIds.Author,
        ["other author"] = SeedIds.Author2,
        ["admin"] = SeedIds.Admin,
    };

    /// <summary>
    /// The course has a quiz and a word, and everyone has a card for that word. The learner is enrolled; Removed was, and
    /// was then removed through the API.
    /// </summary>
    private static async Task<WebApplication> StartAsync(
        CourseStatus status = CourseStatus.Published, CourseVisibility visibility = CourseVisibility.Private)
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            var language = await TestDb.AddLanguageAsync(db);
            var course = await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
            (course.LanguageId, course.Status, course.Visibility, course.InviteCode) = (language.Id, status, visibility, Code);
            var word = new LessonWord { LessonId = SeedIds.CppLesson1, Text = "猫", MeaningVi = "mèo", OrderIndex = 1 };
            db.LessonWords.Add(word);
            db.LessonWords.Add(new LessonWord { LessonId = SeedIds.CppLesson1, Text = "狗", MeaningVi = "chó", OrderIndex = 2 });
            db.Quizzes.Add(new Quiz
            {
                LessonId = SeedIds.CppLesson1,
                PassPercent = 80,
                Questions = [new QuizQuestion { Type = QuizQuestionType.TypedAnswer, Prompt = "Q", Answers = ["A"], OrderIndex = 1 }],
            });
            foreach (var userId in Viewers.Values.OfType<Guid>())
                db.ReviewCards.Add(new ReviewCard { UserId = userId, LessonWordId = word.Id, DueAt = DateTime.UtcNow.AddMinutes(-5) });
            db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = course.Id });
            db.Enrollments.Add(new Enrollment { UserId = Removed, CourseId = course.Id });
            await db.SaveChangesAsync();
        });
        await ExpectAsync(204, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Delete, $"{CoursePath}/learners/{Removed}"));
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

    private static Task<HttpResponseMessage> JoinAsync(WebApplication app, Guid? userId, string? code) =>
        TestApi.SendAsync(app, userId, HttpMethod.Post, "/api/courses/join", new { code });

    private static async Task<T> QueryAsync<T>(WebApplication app, Func<AppDbContext, Task<T>> query)
    {
        await using var scope = app.Services.CreateAsyncScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private static Task ChangeCourseAsync(WebApplication app, Action<Course> change) => QueryAsync(app, async db =>
    {
        change(await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse));
        return await db.SaveChangesAsync();
    });

    private static Task<bool> IsEnrolledAsync(WebApplication app, Guid userId) =>
        QueryAsync(app, db => db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == SeedIds.CppCourse));

    private static string DueQuery => $"dueBefore={Uri.EscapeDataString(DateTimeOffset.UtcNow.AddHours(12).ToString("O"))}";
    private static object NewCards => new { dayStart = DateTimeOffset.UtcNow.AddHours(-1) };
    private static string NewCardsQuery => $"dayStart={Uri.EscapeDataString(DateTimeOffset.UtcNow.AddHours(-1).ToString("O"))}";

    private static object Review() => new
    {
        rating = "Good", reviewedAt = DateTimeOffset.UtcNow, state = "Learning", dueAt = DateTimeOffset.UtcNow.AddMinutes(10),
        stability = 2.3, difficulty = 2.1, scheduledDays = 0, learningStep = 1, reps = 1, lapses = 0,
    };

    private static object PrivateCourse(string slug) => new
    {
        slug, title = "Khóa kín", description = "", level = "Beginner", orderIndex = 1, sequentialLock = false,
        languageCode = "zh", track = "", visibility = "Private",
    };

    private static async Task<object> CorrectAnswersAsync(WebApplication app) => new
    {
        answers = new[]
        {
            new { questionId = await QueryAsync(app, db => db.QuizQuestions.Select(q => q.Id).SingleAsync()), answer = "A" },
        },
    };

    [Theory]
    [InlineData("guest", CourseStatus.Published, CourseVisibility.Public, true, 200, 401, 401, false)]
    [InlineData("stranger", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 403, false)]
    [InlineData("removed", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 403, false)]
    [InlineData("other author", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 403, false)]
    [InlineData("enrolled", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 200, true)]
    [InlineData("owner", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 200, true)]
    [InlineData("admin", CourseStatus.Published, CourseVisibility.Public, true, 200, 200, 200, true)]
    [InlineData("guest", CourseStatus.Published, CourseVisibility.Private, false, 404, 401, 401, false)]
    [InlineData("stranger", CourseStatus.Published, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("removed", CourseStatus.Published, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("other author", CourseStatus.Published, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("enrolled", CourseStatus.Published, CourseVisibility.Private, true, 200, 200, 200, true)]
    [InlineData("owner", CourseStatus.Published, CourseVisibility.Private, true, 200, 200, 200, true)]
    [InlineData("admin", CourseStatus.Published, CourseVisibility.Private, true, 200, 200, 200, true)]
    [InlineData("guest", CourseStatus.Draft, CourseVisibility.Public, false, 404, 401, 401, false)]
    [InlineData("stranger", CourseStatus.Draft, CourseVisibility.Public, false, 404, 404, 404, false)]
    [InlineData("removed", CourseStatus.Draft, CourseVisibility.Public, false, 404, 404, 404, false)]
    [InlineData("other author", CourseStatus.Draft, CourseVisibility.Public, false, 404, 404, 404, false)]
    [InlineData("enrolled", CourseStatus.Draft, CourseVisibility.Public, false, 404, 404, 404, false)]
    [InlineData("owner", CourseStatus.Draft, CourseVisibility.Public, false, 200, 200, 200, true)]
    [InlineData("admin", CourseStatus.Draft, CourseVisibility.Public, false, 200, 200, 200, true)]
    [InlineData("guest", CourseStatus.Draft, CourseVisibility.Private, false, 404, 401, 401, false)]
    [InlineData("stranger", CourseStatus.Draft, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("removed", CourseStatus.Draft, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("other author", CourseStatus.Draft, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("enrolled", CourseStatus.Draft, CourseVisibility.Private, false, 404, 404, 404, false)]
    [InlineData("owner", CourseStatus.Draft, CourseVisibility.Private, false, 200, 200, 200, true)]
    [InlineData("admin", CourseStatus.Draft, CourseVisibility.Private, false, 200, 200, 200, true)]
    public async Task Access(
        string viewer, CourseStatus status, CourseVisibility visibility, bool isListed, int detail, int enroll, int lesson, bool hasCards)
    {
        await using var app = await StartAsync(status, visibility);
        var userId = Viewers[viewer];
        Task<string> CheckAsync(int expected, HttpMethod method, string path, object? body = null) =>
            ExpectAsync(expected, TestApi.SendAsync(app, userId, method, path, body));
        var wasEnrolled = userId is { } id && await IsEnrolledAsync(app, id);

        var list = JsonNode.Parse(await CheckAsync(200, HttpMethod.Get, "/api/courses"))!.AsArray();
        Assert.Equal(isListed, list.Any(c => (string?)c!["slug"] == Slug));
        var profile = await CheckAsync(userId is null ? 401 : 200, HttpMethod.Get, "/api/users/me/profile");
        Assert.Equal(isListed && wasEnrolled, profile.Contains($"\"{Slug}\""));
        await CheckAsync(detail, HttpMethod.Get, $"/api/courses/{Slug}");

        await CheckAsync(lesson, HttpMethod.Get, LessonPath);
        await CheckAsync(lesson, HttpMethod.Get, $"{LessonPath}/quiz");
        await CheckAsync(lesson, HttpMethod.Get, $"{LessonPath}/review-cards?{NewCardsQuery}");
        await CheckAsync(lesson, HttpMethod.Post, $"{LessonPath}/review-cards", NewCards);
        // Allowed to try, but this lesson has a quiz to pass first.
        await CheckAsync(lesson == 200 ? 409 : lesson, HttpMethod.Post, $"{LessonPath}/complete");
        await CheckAsync(lesson, HttpMethod.Post, $"{LessonPath}/quiz/attempts", await CorrectAnswersAsync(app));

        var due = await CheckAsync(userId is null ? 401 : 200, HttpMethod.Get, $"/api/review-cards/due?{DueQuery}");
        var courses = await CheckAsync(userId is null ? 401 : 200, HttpMethod.Get, $"/api/review-cards/courses?{DueQuery}");
        if (userId is not null)
        {
            Assert.Equal(hasCards ? 2 : 0, (int)JsonNode.Parse(due)!["total"]!);
            Assert.Equal(hasCards ? 1 : 0, JsonNode.Parse(courses)!.AsArray().Count);
        }
        var cardId = await QueryAsync(app, db => db.ReviewCards
            .Where(c => c.UserId == (userId ?? SeedIds.Learner) && c.LessonWord!.OrderIndex == 1).Select(c => c.Id).SingleAsync());
        await CheckAsync(userId is null ? 401 : hasCards ? 200 : 404, HttpMethod.Post, $"/api/review-cards/{cardId}/reviews", Review());

        // Last, because it lets people in.
        await CheckAsync(enroll, HttpMethod.Post, $"/api/courses/{Slug}/enroll");
        if (userId is { } someone)
            Assert.Equal(wasEnrolled || enroll == 200, await IsEnrolledAsync(app, someone));
        // Hidden is not deleted.
        Assert.Equal(Viewers.Count - 1, await QueryAsync(app, db => db.ReviewCards.CountAsync(c => c.LessonWord!.OrderIndex == 1)));
    }

    /// <summary>The profile also lists courses with progress and no enrollment, so progress alone must not show a private one.</summary>
    [Fact]
    public async Task Profile_HidesAPrivateCourse_FromARemovedLearnerWithProgress()
    {
        await using var app = await StartAsync();
        await QueryAsync(app, db =>
        {
            db.LessonProgress.Add(new LessonProgress { UserId = Removed, LessonId = SeedIds.CppLesson1 });
            return db.SaveChangesAsync();
        });
        Task<string> ProfileAsync() => ExpectAsync(200, TestApi.SendAsync(app, Removed, HttpMethod.Get, "/api/users/me/profile"));

        Assert.DoesNotContain(Slug, await ProfileAsync());
        await ChangeCourseAsync(app, c => c.Visibility = CourseVisibility.Public);
        Assert.Contains(Slug, await ProfileAsync());
    }

    [Fact]
    public async Task OutsidersGetTheSameAnswer_AsForACourseThatDoesNotExist()
    {
        await using var app = await StartAsync();
        var title = await QueryAsync(app, db => db.Courses.Where(c => c.Id == SeedIds.CppCourse).Select(c => c.Title).SingleAsync());

        async Task<string> NotFoundAsync(Guid? userId, HttpMethod method, string path)
        {
            var body = await ExpectAsync(404, TestApi.SendAsync(app, userId, method, path));
            Assert.DoesNotContain(title, body);
            var problem = JsonNode.Parse(body)!.AsObject();
            problem.Remove("traceId");
            return problem.ToJsonString();
        }

        foreach (var userId in new Guid?[] { null, Stranger, Removed, SeedIds.Author2 })
        {
            Assert.Equal(
                await NotFoundAsync(userId, HttpMethod.Get, "/api/courses/khong-ton-tai"),
                await NotFoundAsync(userId, HttpMethod.Get, $"/api/courses/{Slug}"));
            if (userId is null)
                continue;
            Assert.Equal(
                await NotFoundAsync(userId, HttpMethod.Post, "/api/courses/khong-ton-tai/enroll"),
                await NotFoundAsync(userId, HttpMethod.Post, $"/api/courses/{Slug}/enroll"));
            Assert.Equal(
                await NotFoundAsync(userId, HttpMethod.Get, $"/api/lessons/{Guid.NewGuid()}"),
                await NotFoundAsync(userId, HttpMethod.Get, LessonPath));
        }
    }

    [Theory]
    [InlineData("ABCDE23456")]
    [InlineData("abcde23456")]
    [InlineData("ABCDE-23456")]
    [InlineData(" abcde – 23456\n")]
    public async Task Join_LetsTheLearnerIn_HoweverTheCodeIsTyped(string typed)
    {
        await using var app = await StartAsync();

        var joined = JsonNode.Parse(await ExpectAsync(200, JoinAsync(app, Stranger, typed)))!;

        Assert.Equal(Slug, (string?)joined["slug"]);
        await ExpectAsync(200, TestApi.SendAsync(app, Stranger, HttpMethod.Get, $"/api/courses/{Slug}"));
        await ExpectAsync(200, TestApi.SendAsync(app, Stranger, HttpMethod.Get, LessonPath));
    }

    [Fact]
    public async Task Join_GivesOneAnswer_ToEveryCodeThatDoesNotWork()
    {
        await using var app = await StartAsync();
        var problems = new List<string?>();
        async Task FailAsync(string code) =>
            problems.Add((string?)JsonNode.Parse(await ExpectAsync(404, JoinAsync(app, Stranger, code)))!["detail"]);

        await FailAsync("ZZZZZ99999");
        await FailAsync("ABC");
        await FailAsync("ABCDE2345\0");
        await ChangeCourseAsync(app, c => c.Status = CourseStatus.Draft);
        await FailAsync(Code);
        await ChangeCourseAsync(app, c => (c.Status, c.Visibility) = (CourseStatus.Published, CourseVisibility.Public));
        await FailAsync(Code);
        await ChangeCourseAsync(app, c => c.Visibility = CourseVisibility.Private);
        await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Post, $"{CoursePath}/invite-code"));
        await FailAsync(Code);

        Assert.Equal(ErrorMessages.InviteCodeInvalid, Assert.Single(problems.Distinct()));
        Assert.False(await IsEnrolledAsync(app, Stranger));
    }

    [Fact]
    public async Task Join_ChecksTheRequest()
    {
        await using var app = await StartAsync();

        await ExpectAsync(400, JoinAsync(app, Stranger, ""));
        await ExpectAsync(400, JoinAsync(app, Stranger, null));
        await ExpectAsync(400, JoinAsync(app, Stranger, new string('A', 101)));
        await ExpectAsync(401, JoinAsync(app, null, Code));
    }

    [Fact]
    public async Task Join_Twice_KeepsOneEnrollment()
    {
        await using var app = await StartAsync();

        await ExpectAsync(200, JoinAsync(app, Stranger, Code));
        await ExpectAsync(200, JoinAsync(app, Stranger, Code));

        Assert.Equal(1, await QueryAsync(app, db => db.Enrollments.CountAsync(e => e.UserId == Stranger)));
    }

    [Fact]
    public async Task InviteCode_CanBeReadAndChanged_ByTheOwnerAndAdminOnly()
    {
        await using var app = await StartAsync();
        var path = $"{CoursePath}/invite-code";
        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Post })
        {
            await ExpectAsync(401, TestApi.SendAsync(app, null, method, path));
            await ExpectAsync(403, TestApi.SendAsync(app, SeedIds.Learner, method, path));
            await ExpectAsync(403, TestApi.SendAsync(app, SeedIds.Author2, method, path));
        }

        async Task<string> CodeAsync(Guid userId, HttpMethod method) =>
            (string)JsonNode.Parse(await ExpectAsync(200, TestApi.SendAsync(app, userId, method, path)))!["code"]!;
        Assert.Equal(Code, await CodeAsync(SeedIds.Author, HttpMethod.Get));
        var changed = await CodeAsync(SeedIds.Admin, HttpMethod.Post);
        Assert.NotEqual(Code, changed);
        Assert.Equal(changed, await CodeAsync(SeedIds.Author, HttpMethod.Get));

        // Who was in stays in, the new code works, the old one does not.
        await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Learner, HttpMethod.Get, LessonPath));
        await ExpectAsync(404, JoinAsync(app, Stranger, Code));
        await ExpectAsync(200, JoinAsync(app, Stranger, changed));

        await ChangeCourseAsync(app, c => c.Visibility = CourseVisibility.Public);
        await ExpectAsync(409, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Get, path));
        await ExpectAsync(409, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Post, path));
    }

    [Fact]
    public async Task NoOtherAnswerHasTheCode()
    {
        await using var app = await StartAsync();
        var quiz = await CorrectAnswersAsync(app);
        var cardId = await QueryAsync(app, db => db.ReviewCards.Where(c => c.UserId == SeedIds.Learner).Select(c => c.Id).SingleAsync());
        var checkedCount = 0;
        async Task CheckAsync(Guid userId, HttpMethod method, string path, object? body = null, int status = 200)
        {
            var json = await ExpectAsync(status, TestApi.SendAsync(app, userId, method, path, body));
            foreach (var code in await QueryAsync(app, db => db.Courses.Select(c => c.InviteCode).ToListAsync()))
                Assert.False(code is not null && json.Contains(code), path);
            Assert.DoesNotContain("invite", json, StringComparison.OrdinalIgnoreCase);
            checkedCount++;
        }

        foreach (var userId in new[] { SeedIds.Learner, SeedIds.Author, SeedIds.Admin })
        {
            await CheckAsync(userId, HttpMethod.Get, "/api/courses");
            await CheckAsync(userId, HttpMethod.Get, $"/api/courses/{Slug}");
            await CheckAsync(userId, HttpMethod.Post, $"/api/courses/{Slug}/enroll");
            await CheckAsync(userId, HttpMethod.Get, "/api/users/me/profile");
            await CheckAsync(userId, HttpMethod.Get, LessonPath);
            await CheckAsync(userId, HttpMethod.Get, $"{LessonPath}/quiz");
            await CheckAsync(userId, HttpMethod.Post, $"{LessonPath}/review-cards", NewCards);
            await CheckAsync(userId, HttpMethod.Get, $"/api/review-cards/due?{DueQuery}");
            await CheckAsync(userId, HttpMethod.Get, $"/api/review-cards/courses?{DueQuery}");
        }
        await CheckAsync(SeedIds.Learner, HttpMethod.Post, "/api/courses/join", new { code = Code });
        await CheckAsync(SeedIds.Learner, HttpMethod.Post, $"{LessonPath}/quiz/attempts", quiz);
        await CheckAsync(SeedIds.Learner, HttpMethod.Post, $"/api/review-cards/{cardId}/reviews", Review());
        // The manage lists use the same DTO as the learner pages.
        await CheckAsync(SeedIds.Author, HttpMethod.Get, "/api/manage/courses");
        await CheckAsync(SeedIds.Author, HttpMethod.Get, CoursePath);
        await CheckAsync(SeedIds.Author, HttpMethod.Get, $"{CoursePath}/learners");
        await CheckAsync(SeedIds.Author, HttpMethod.Post, $"{CoursePath}/publish");
        await CheckAsync(SeedIds.Author, HttpMethod.Post, $"{CoursePath}/publish");
        await CheckAsync(SeedIds.Author, HttpMethod.Put, CoursePath, PrivateCourse(Slug));
        await CheckAsync(SeedIds.Author, HttpMethod.Post, "/api/manage/courses", PrivateCourse("khoa-moi"), 201);
        Assert.Equal(2, await QueryAsync(app, db => db.Courses.CountAsync(c => c.InviteCode != null)));
        Assert.Equal(37, checkedCount);
    }

    [Fact]
    public async Task SavingWithoutVisibility_KeepsAPrivateCoursePrivate()
    {
        await using var app = await StartAsync();
        // What a page from before this field sends.
        var old = new { slug = Slug, title = "Đổi tên", description = "", level = "Beginner", orderIndex = 1, sequentialLock = false, languageCode = "zh", track = "" };

        var saved = JsonNode.Parse(await ExpectAsync(200, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Put, CoursePath, old)))!;
        Assert.Equal(("Đổi tên", "Private"), ((string?)saved["title"], (string?)saved["visibility"]));
        await ExpectAsync(404, TestApi.SendAsync(app, Stranger, HttpMethod.Get, $"/api/courses/{Slug}"));

        var created = JsonNode.Parse(await ExpectAsync(201, TestApi.SendAsync(
            app, SeedIds.Author, HttpMethod.Post, "/api/manage/courses", old with { slug = "khoa-moi" })))!;
        Assert.Equal("Public", (string?)created["visibility"]);

        await ExpectAsync(400, TestApi.SendAsync(app, SeedIds.Author, HttpMethod.Put, CoursePath, new
        {
            old.slug, old.title, old.description, old.level, old.orderIndex, old.sequentialLock, old.languageCode, visibility = 7,
        }));
    }

    [Fact]
    public async Task Language_EmptyMeansNone_AndIsRefusedOnceThereAreWords()
    {
        await using var app = await StartAsync();
        static JsonObject Course(string slug, JsonNode? languageCode) => new()
        {
            ["slug"] = slug, ["title"] = "Toán", ["description"] = "", ["level"] = "Beginner", ["orderIndex"] = 1,
            ["sequentialLock"] = false, ["track"] = " Toán 6 ", ["languageCode"] = languageCode,
        };
        Task<string> SaveAsync(int expected, JsonNode course, Guid? userId = null) =>
            ExpectAsync(expected, TestApi.SendAsync(app, userId ?? SeedIds.Author, HttpMethod.Put, CoursePath, course));
        Task<Guid?> LanguageAsync() =>
            QueryAsync(app, db => db.Courses.Where(c => c.Id == SeedIds.CppCourse).Select(c => c.LanguageId).SingleAsync());

        // None of these may take the language away by accident.
        var missing = Course(Slug, null);
        missing.Remove("languageCode");
        foreach (var course in new[] { missing, Course(Slug, null) })
            Assert.Contains("languageCode", JsonNode.Parse(await SaveAsync(400, course))!["errors"]!.AsObject().Select(e => e.Key));
        foreach (var code in new[] { " ", "xx" })
            Assert.Equal(ErrorMessages.LanguageNotFound, (string?)JsonNode.Parse(await SaveAsync(400, Course(Slug, code)))!["detail"]);

        // The course has words.
        Assert.Equal(ErrorMessages.CourseLanguageInUse, (string?)JsonNode.Parse(await SaveAsync(409, Course(Slug, "")))!["detail"]);
        Assert.NotNull(await LanguageAsync());
        await SaveAsync(403, Course(Slug, ""), SeedIds.Author2);
        await SaveAsync(200, Course(Slug, "zh"));

        // An old course that never had a language can be saved, with words or without.
        await ChangeCourseAsync(app, c => c.LanguageId = null);
        await SaveAsync(200, Course(Slug, ""));
        await SaveAsync(200, Course(Slug, "zh"));
        await QueryAsync(app, async db =>
        {
            db.LessonWords.RemoveRange(await db.LessonWords.ToListAsync());
            return await db.SaveChangesAsync();
        });
        var saved = JsonNode.Parse(await SaveAsync(200, Course(Slug, "")))!;
        Assert.Equal((null, null, "Toán 6"), ((string?)saved["languageCode"], (string?)saved["languageName"], (string?)saved["track"]));
        Assert.Null(await LanguageAsync());

        var created = JsonNode.Parse(await ExpectAsync(201, TestApi.SendAsync(
            app, SeedIds.Author, HttpMethod.Post, "/api/manage/courses", Course("toan-6", ""))))!;
        Assert.Null(created["languageCode"]);
    }

    [Fact]
    public async Task JoinLimit_CountsPerAccount_IncludingSuccess()
    {
        await using var app = await StartAsync();

        await ExpectAsync(200, JoinAsync(app, Stranger, Code));
        for (var i = 1; i < AuthRateLimiting.JoinLimit; i++)
            await ExpectAsync(404, JoinAsync(app, Stranger, "ZZZZZ99999"));

        var rejected = JsonNode.Parse(await ExpectAsync(429, JoinAsync(app, Stranger, Code)))!;
        Assert.Equal(ErrorMessages.TooManyRequests, (string?)rejected["detail"]);
        // Same address, another account. And only joining is limited.
        await ExpectAsync(200, JoinAsync(app, Removed, Code));
        await ExpectAsync(200, TestApi.SendAsync(app, Stranger, HttpMethod.Get, "/api/courses"));
    }

    [Fact]
    public async Task JoinLimit_DoesNotCountGuests()
    {
        await using var app = await StartAsync();

        for (var i = 0; i <= AuthRateLimiting.JoinLimit; i++)
            await ExpectAsync(401, JoinAsync(app, null, Code));
    }

    [Fact]
    public async Task LoginLimit_StillCountsByAddress_WhoeverIsLoggedIn()
    {
        await using var app = await StartAsync();
        var wrong = new { email = "nobody@example.com", password = "wrong-password" };
        Task<HttpResponseMessage> LoginAsync(Guid? userId) =>
            TestApi.SendAsync(app, userId, HttpMethod.Post, "/api/auth/login", wrong);

        // Tokens of different accounts, or none: one address, one limit.
        var accounts = new Guid?[] { null, Stranger, Removed };
        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            await ExpectAsync(401, LoginAsync(accounts[i % accounts.Length]));
        await ExpectAsync(429, LoginAsync(SeedIds.Learner));
        await ExpectAsync(429, LoginAsync(null));
    }

    [Fact]
    public async Task LoginLimit_AlsoCountsTokensThatAreNotAccepted()
    {
        await using var app = await StartAsync();
        var deleted = app.Services.GetRequiredService<JwtTokenGenerator>().Create(new User { Id = Guid.NewGuid(), DisplayName = "Gone" });
        async Task<HttpResponseMessage> LoginAsync(string token)
        {
            using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return await client.PostAsJsonAsync("/api/auth/login", new { email = "nobody@example.com", password = "wrong-password" });
        }

        for (var i = 0; i < AuthRateLimiting.LoginLimit; i++)
            await ExpectAsync(401, LoginAsync(i % 2 == 0 ? "broken" : deleted));
        await ExpectAsync(429, LoginAsync("broken"));
        await ExpectAsync(429, LoginAsync(deleted));
    }

    [Fact]
    public async Task RegisterLimit_StillCountsByAddress_WhoeverIsLoggedIn()
    {
        await using var app = await StartAsync();
        Task<HttpResponseMessage> RegisterAsync(Guid? userId) => TestApi.SendAsync(app, userId, HttpMethod.Post,
            "/api/auth/register", new { email = $"{Guid.NewGuid():N}@example.com", password = "test-password" });

        var accounts = new Guid?[] { null, Stranger, Removed };
        for (var i = 0; i < AuthRateLimiting.RegisterLimit; i++)
            await ExpectAsync(201, RegisterAsync(accounts[i % accounts.Length]));
        await ExpectAsync(429, RegisterAsync(SeedIds.Learner));
        await ExpectAsync(429, RegisterAsync(null));
    }
}
