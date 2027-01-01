// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm nextDueAt
// 2026-12-31: tạo file, sổ câu sai qua HTTP: JSON thật, mã lỗi, quyền

using System.Net;
using System.Text.Json;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Mistakes;

public class MistakeApiTests
{
    private const string Path = "/api/mistakes";
    private static readonly Guid QuestionId = Guid.NewGuid();

    private static async Task<WebApplication> StartAsync()
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            if (!await db.Enrollments.AnyAsync(e => e.UserId == SeedIds.Learner && e.CourseId == SeedIds.CppCourse))
                db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
            var question = new QuizQuestion { Id = QuestionId, Prompt = "Câu hỏi", Options = ["A", "B"], Answers = ["A"], Explanation = "Vì" };
            db.QuizAttempts.Add(new QuizAttempt
            {
                UserId = SeedIds.Learner, TotalCount = 1,
                Quiz = new Quiz { LessonId = SeedIds.CppLesson1, Questions = [question] },
                Answers = [new QuizAttemptAnswer { Question = question, Prompt = question.Prompt, GivenAnswer = "B" }],
            });
            await db.SaveChangesAsync();
        });
        return app;
    }

    private static async Task<(HttpStatusCode Status, JsonElement Json)> SendAsync(
        WebApplication app, Guid? user, HttpMethod method, string path, object? body = null)
    {
        using var response = await TestApi.SendAsync(app, user, method, path, body);
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, text.Length == 0 ? default : JsonDocument.Parse(text).RootElement);
    }

    private static string[] Names(JsonElement json) => json.EnumerateObject().Select(p => p.Name).ToArray();

    [Fact]
    public async Task Sends_what_the_frontend_expects()
    {
        await using var app = await StartAsync();
        var book = (await SendAsync(app, SeedIds.Learner, HttpMethod.Get, Path)).Json;
        Assert.Equal(["total", "dueCount", "nextDueAt", "rememberedCount", "serverNow", "courses", "passages", "items"], Names(book));
        Assert.EndsWith("Z", book.GetProperty("serverNow").GetString());
        Assert.Equal(["id", "title", "language", "total", "dueCount", "nextDueAt"], Names(book.GetProperty("courses")[0]));
        var item = book.GetProperty("items")[0];
        Assert.Equal(
            ["questionId", "courseId", "lessonId", "assignmentId", "sourceTitle", "type", "prompt", "audioText", "wordText", "options",
                "correctAnswers", "explanation", "passageId", "givenAnswer", "wrongAt", "rightCount", "retryAt", "revision"], Names(item));
        Assert.Equal("SingleChoice", item.GetProperty("type").GetString());

        var practice = (await SendAsync(app, SeedIds.Learner, HttpMethod.Get, $"{Path}/practice?courseId={SeedIds.CppCourse}")).Json;
        Assert.Equal(1, practice.GetProperty("items").GetArrayLength());

        var (status, result) = await SendAsync(app, SeedIds.Learner, HttpMethod.Post, $"{Path}/{QuestionId}/answers",
            new { id = Guid.NewGuid(), answer = "A", revision = item.GetProperty("revision").GetString() });
        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(["isCorrect", "givenAnswer", "correctAnswers", "explanation", "rightCount", "retryAt", "hasLeft", "serverNow"], Names(result));
        Assert.EndsWith("Z", result.GetProperty("retryAt").GetString());

        var summary = (await SendAsync(app, SeedIds.Learner, HttpMethod.Get, $"{Path}/summary")).Json;
        Assert.Equal(["total", "dueCount", "nextDueAt", "serverNow"], Names(summary));
        Assert.Equal((1, 0), (summary.GetProperty("total").GetInt32(), summary.GetProperty("dueCount").GetInt32()));
    }

    [Fact]
    public async Task Refuses_guests_and_what_cannot_be_graded()
    {
        await using var app = await StartAsync();
        var answers = $"{Path}/{QuestionId}/answers";
        object Body(object? id = null, object? answer = null, string? revision = "old") =>
            new { id = id ?? Guid.NewGuid(), answer = answer ?? "A", revision };

        foreach (var path in new[] { Path, $"{Path}/summary", $"{Path}/practice" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(app, null, HttpMethod.Get, path)).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(app, null, HttpMethod.Post, answers, Body())).Status);

        foreach (var bad in new[]
        {
            Body(id: Guid.Empty), Body(id: "x"), Body(answer: " "), Body(answer: new string('a', 301)), Body(answer: "a\0"), Body(revision: ""), Body(revision: null),
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync(app, SeedIds.Learner, HttpMethod.Post, answers, bad)).Status);

        // Not in the book of the caller: someone else's, one that does not exist.
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(app, SeedIds.Author2, HttpMethod.Post, answers, Body())).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(app, SeedIds.Learner, HttpMethod.Post, $"{Path}/{Guid.NewGuid()}/answers", Body())).Status);

        var changed = await SendAsync(app, SeedIds.Learner, HttpMethod.Post, answers, Body());
        Assert.Equal((HttpStatusCode.Conflict, "QuizChanged"), (changed.Status, changed.Json.GetProperty("code").GetString()));
    }
}
