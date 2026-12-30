// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm serverNow
// 2026-12-29: tạo file, bài tập về nhà qua HTTP: JSON thật, mã lỗi, quyền

using System.Net;
using System.Text.Json;
using Llm.Application.Assignments;
using Llm.Application.Common;
using Llm.Application.Quizzes;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static Llm.Application.Tests.Assignments.HomeworkClass;

namespace Llm.Application.Tests.Assignments;

public class AssignmentApiTests
{
    private static readonly HttpMethod Get = HttpMethod.Get, Post = HttpMethod.Post, Put = HttpMethod.Put, Delete = HttpMethod.Delete;

    private static async Task<WebApplication> StartAsync()
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            db.Enrollments.RemoveRange(await db.Enrollments.ToListAsync());
            db.Enrollments.AddRange(new[] { Learner, Minh }.Select(id => new Enrollment { UserId = id, CourseId = CourseId, CreatedAt = DateTime.UtcNow.AddDays(-5) }));
            await db.SaveChangesAsync();
            await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(LessonId, QuizInput("LessonPrompt"), CancellationToken.None);
        });
        return app;
    }

    private static object Form(object? lessonId, bool showAfterDue = true) => new
    {
        title = "Homework", dueAt = DateTimeOffset.UtcNow.AddDays(1), maxAttempts = 1, allowLate = false, showAnswersAfterDue = showAfterDue,
        isForWholeClass = true, sourceLessonId = lessonId,
    };

    private static async Task<(HttpStatusCode Status, string Text, JsonElement Json)> SendAsync(
        WebApplication app, Guid? user, HttpMethod method, string path, object? body = null)
    {
        var response = await TestApi.SendAsync(app, user, method, path, body);
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, text, text.Length == 0 ? default : JsonDocument.Parse(text).RootElement);
    }

    [Fact]
    public async Task HiddenAnswers_AreInNoAnswerForTheLearner()
    {
        await using var app = await StartAsync();
        var created = await SendAsync(app, SeedIds.Author, Post, $"/api/manage/courses/{CourseId}/assignments", Form(LessonId));
        Assert.Equal(HttpStatusCode.Created, created.Status);
        var path = $"/api/assignments/{created.Json.GetProperty("id").GetString()}";
        var quiz = await SendAsync(app, Learner, Get, path + "/quiz");
        var code = Guid.NewGuid();
        // The last question is wrong.
        var body = new
        {
            clientId = code,
            answers = quiz.Json.GetProperty("questions").EnumerateArray()
                .Select((q, i) => new { questionId = q.GetProperty("id").GetString(), answer = i == 2 ? "B" : "A" }).ToArray(),
        };

        var seen = new List<string> { quiz.Text };
        foreach (var (method, url, content) in new (HttpMethod, string, object?)[]
        {
            (Post, path + "/quiz/attempts", body), (Post, path + "/quiz/attempts", body), (Get, path + "/result", null), (Get, path, null), (Get, "/api/assignments", null),
        })
        {
            var (status, text, _) = await SendAsync(app, Learner, method, url, content);
            Assert.Equal(HttpStatusCode.OK, status);
            seen.Add(text);
        }

        Assert.All(seen, text =>
        {
            foreach (var secret in new[] { "Secret", "isCorrect", "givenAnswer", "correctAnswers", "currentAnswers", "wordText", "explanation" })
                Assert.DoesNotContain(secret, text);
        });
        Assert.All(seen.Skip(1), text => Assert.Contains("\"scorePercent\":66", text));
        Assert.Contains("\"isRepeat\":true", seen[2]);
        // In UTC and marked as such, or the browser would take it for local time.
        Assert.All(seen.Skip(3), text => Assert.Matches("\"serverNow\":\"[^\"]+Z\"", text));

        // The attempt is used up; the due time passes, and the answers open.
        body = body with { clientId = Guid.NewGuid() };
        var refused = await SendAsync(app, Learner, Post, path + "/quiz/attempts", body);
        Assert.Equal((HttpStatusCode.Conflict, "AttemptsUsedUp"), (refused.Status, refused.Json.GetProperty("code").GetString()));
        await TestApiDueAsync(app, DateTime.UtcNow.AddMinutes(-3));
        Assert.Contains("SecretExplanation1", (await SendAsync(app, Learner, Get, path + "/result")).Text);
        var late = await SendAsync(app, Minh, Post, path + "/quiz/attempts", body);
        Assert.Equal((HttpStatusCode.Conflict, "AssignmentClosed"), (late.Status, late.Json.GetProperty("code").GetString()));
        Assert.Equal("Overdue", (await SendAsync(app, Minh, Get, path)).Json.GetProperty("status").GetString());
    }

    private static async Task TestApiDueAsync(WebApplication app, DateTime due)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<Application.Abstractions.IAppDbContext>();
        (await db.Assignments.SingleAsync()).DueAt = due;
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task EveryRoute_ChecksWhoIsAsking()
    {
        await using var app = await StartAsync();
        var id = (await SendAsync(app, SeedIds.Author, Post, $"/api/manage/courses/{CourseId}/assignments", Form(LessonId))).Json.GetProperty("id").GetString();
        var manage = $"/api/manage/assignments/{id}";
        var due = new { dueAt = DateTimeOffset.UtcNow.AddDays(3) };
        (HttpMethod Method, string Path, object? Body, HttpStatusCode Ok)[] teacher =
        [
            (Get, $"/api/manage/courses/{CourseId}/assignments", null, HttpStatusCode.OK),
            (Post, $"/api/manage/courses/{CourseId}/assignments", Form(null), HttpStatusCode.Created),
            (Get, manage, null, HttpStatusCode.OK),
            (Get, manage + "/results", null, HttpStatusCode.OK),
            (Get, manage + "/quiz", null, HttpStatusCode.OK),
            (Put, manage + "/quiz", QuizInput("New", 1), HttpStatusCode.OK),
            (Post, manage + "/assign", null, HttpStatusCode.OK),
            (Put, $"{manage}/learners/{Learner}/due", due, HttpStatusCode.NoContent),
            (Delete, $"{manage}/learners/{Learner}/due", null, HttpStatusCode.NoContent),
            (Delete, manage, null, HttpStatusCode.NoContent),
        ];
        string[] learner = ["/api/assignments", $"/api/assignments/{id}", $"/api/assignments/{id}/quiz"];

        foreach (var path in learner)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(app, null, Get, path)).Status);
            Assert.Equal(HttpStatusCode.OK, (await SendAsync(app, Learner, Get, path)).Status);
        }
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(app, SeedIds.Author2, Get, learner[1])).Status);
        foreach (var (method, path, body, _) in teacher)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(app, null, method, path, body)).Status);
            Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(app, Learner, method, path, body)).Status);
            Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(app, SeedIds.Author2, method, path, body)).Status);
        }
        foreach (var (method, path, body, ok) in teacher)
            Assert.Equal((path, ok), (path, (await SendAsync(app, SeedIds.Author, method, path, body)).Status));
    }

    [Fact]
    public async Task OtherConflicts_HaveNoCode()
    {
        await using var app = await StartAsync();

        var conflict = await SendAsync(app, SeedIds.Author, Put, $"/api/manage/lessons/{LessonId}/quiz", QuizInput("Old"));

        Assert.Equal(HttpStatusCode.Conflict, conflict.Status);
        Assert.False(conflict.Json.TryGetProperty("code", out _));
    }
}
