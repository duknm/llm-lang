// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca câu trả lời bằng số
// 2026-12-28: tạo file

using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace Llm.Application.Tests.Courses;

/// <summary>
/// Importing chapters over real HTTP, into the C++ course of the seed data, owned by Author. The lock against two imports
/// at the same time needs PostgreSQL and is not covered here.
/// </summary>
public class ImportChaptersTests
{
    private static readonly string CoursePath = $"/api/manage/courses/{SeedIds.CppCourse}";
    private static readonly string ImportPath = $"{CoursePath}/chapters/import";

    private static async Task<WebApplication> StartAsync()
    {
        var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, db => TestDb.AddLanguageAsync(db));
        return app;
    }

    private static JsonNode Sample() =>
        JsonNode.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Courses", "chuong-mau.json")))!;

    private static JsonObject Question(string answer = "a") => new()
    {
        ["type"] = "SingleChoice", ["prompt"] = "Prompt", ["options"] = new JsonArray("a", "b"), ["answers"] = new JsonArray(answer),
    };

    private static JsonObject Lesson(string? title = "Lesson") => new() { ["title"] = title };

    private static JsonObject Chapter(string? title, params JsonNode?[] lessons) =>
        new() { ["title"] = title, ["lessons"] = new JsonArray(lessons) };

    private static JsonObject FileOf(params JsonNode?[] chapters) => new() { ["chapters"] = new JsonArray(chapters) };

    private static Task<HttpResponseMessage> ImportAsync(WebApplication app, JsonNode file, Guid? userId = null) =>
        TestApi.SendAsync(app, userId ?? SeedIds.Author, HttpMethod.Post, ImportPath, file);

    /// <summary>Path and message of every error.</summary>
    private static async Task<Dictionary<string, string[]>> ErrorsAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = (await response.Content.ReadFromJsonAsync<JsonNode>())!;
        return problem["errors"]!.AsObject().ToDictionary(e => e.Key, e => e.Value!.AsArray().Select(m => (string)m!).ToArray());
    }

    private static async Task<T> QueryAsync<T>(WebApplication app, Func<AppDbContext, Task<T>> query)
    {
        await using var scope = app.Services.CreateAsyncScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private static Task<string> CountsAsync(WebApplication app) => QueryAsync(app, async db => string.Join(' ',
        await db.Chapters.CountAsync(), await db.Lessons.CountAsync(), await db.LessonWords.CountAsync(),
        await db.LessonWordSets.CountAsync(), await db.Quizzes.CountAsync(), await db.QuizQuestions.CountAsync(),
        await db.QuizPassages.CountAsync()));

    private static async Task<JsonNode> GetAsync(WebApplication app, string path, Guid? userId = null)
    {
        var response = await TestApi.SendAsync(app, userId ?? SeedIds.Author, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonNode>())!;
    }

    [Fact]
    public async Task Sample_IsImportedAtTheEnd_InOrder()
    {
        await using var app = await StartAsync();
        var before = (await GetAsync(app, CoursePath))["chapters"]!.AsArray();

        var response = await ImportAsync(app, Sample());

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(CoursePath, response.Headers.Location?.ToString());
        Assert.Equal(new ImportChaptersResponse(2, 3, 4, 7), await response.Content.ReadFromJsonAsync<ImportChaptersResponse>());
        var after = (await GetAsync(app, CoursePath))["chapters"]!.AsArray();
        Assert.Equal(before.Select(c => c!.ToJsonString()), after.Take(before.Count).Select(c => c!.ToJsonString()));
        Assert.Equal(["Chương mẫu 1: Làm quen", "Chương mẫu 2: Đề luyện nhỏ"], after.Skip(before.Count).Select(c => (string)c!["title"]!));
        Assert.Equal(["Cách học chương này", "Đồ vật trong lớp học"],
            after[before.Count]!["lessons"]!.AsArray().Select(l => (string)l!["title"]!));
        var lastBefore = before.Max(c => (int)c!["orderIndex"]!);
        Assert.Equal([lastBefore + 1, lastBefore + 2], after.Skip(before.Count).Select(c => (int)c!["orderIndex"]!));
    }

    [Fact]
    public async Task NumberAnswers_AreImported_AndCheckedLikeInTheEditor()
    {
        await using var app = await StartAsync();
        JsonObject FileWith(params string[] answers) => FileOf(Chapter("Phân số", new JsonObject
        {
            ["title"] = "Lesson",
            ["quiz"] = new JsonObject
            {
                ["passPercent"] = 80,
                ["questions"] = new JsonArray(new JsonObject
                {
                    ["type"] = "NumberAnswer", ["prompt"] = "$\\frac{1}{2} = ?$",
                    ["answers"] = new JsonArray(answers.Select(a => (JsonNode?)a).ToArray()),
                }),
            },
        }));

        var error = Assert.Single(await ErrorsAsync(await ImportAsync(app, FileWith("0,5", "1.234"))));
        Assert.Equal("chapters[0].Lessons[0].Quiz.Questions[0].Answers", error.Key);
        Assert.Equal(["Đáp án \"1.234\" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234."], error.Value);

        Assert.Equal(HttpStatusCode.Created, (await ImportAsync(app, FileWith("0,5"))).StatusCode);
        var question = await QueryAsync(app, db => db.QuizQuestions.SingleAsync(q => q.Type == QuizQuestionType.NumberAnswer));
        Assert.Equal(("$\\frac{1}{2} = ?$", "0,5", 0), (question.Prompt, question.Answers.Single(), question.Options.Count));
    }

    [Fact]
    public async Task Import_StoresTheSameAsTheEditors_AndTheEditorsCanGoOn()
    {
        await using var app = await StartAsync();
        var file = Sample();
        // Texts that the editors clean before they store them.
        var words = file["chapters"]![0]!["lessons"]![1]!["words"]!.AsArray();
        words[0]!["text"] = "  de\u0301sk ";
        words[0]!["textAlt"] = " d\u00E9sk";
        words[1]!["example"] = "  ";
        file["chapters"]![0]!["lessons"]![1]!["title"] = "  Đồ vật  ";
        Assert.Equal(HttpStatusCode.Created, (await ImportAsync(app, file)).StatusCode);

        // The same lessons once more, by hand.
        async Task<JsonNode> SendAsync(HttpMethod method, string path, JsonNode body)
        {
            var response = await TestApi.SendAsync(app, SeedIds.Author, method, path, body);
            Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
            return response.StatusCode == HttpStatusCode.NoContent ? new JsonObject() : (await response.Content.ReadFromJsonAsync<JsonNode>())!;
        }
        var chapterId = (string)(await SendAsync(HttpMethod.Post, "/api/manage/chapters",
            new JsonObject { ["courseId"] = SeedIds.CppCourse, ["title"] = "By hand", ["orderIndex"] = 99 }))["id"]!;
        var inputs = file["chapters"]!.AsArray().SelectMany(c => c!["lessons"]!.AsArray()).ToList();
        var byHand = new List<string>();
        for (var i = 0; i < inputs.Count; i++)
        {
            var id = (string)(await SendAsync(HttpMethod.Post, "/api/manage/lessons", new JsonObject
            {
                ["chapterId"] = chapterId, ["title"] = (string)inputs[i]!["title"]!, ["orderIndex"] = i + 1,
                ["contentMarkdown"] = (string?)inputs[i]!["contentMarkdown"], ["videoUrl"] = (string?)inputs[i]!["videoUrl"],
            }))["id"]!;
            byHand.Add(id);
            if (inputs[i]!["words"] is JsonArray { Count: > 0 } list)
                await SendAsync(HttpMethod.Put, $"/api/manage/lessons/{id}/words", new JsonObject { ["version"] = 0, ["words"] = list.DeepClone() });
            if (inputs[i]!["quiz"] is { } quiz)
                await SendAsync(HttpMethod.Put, $"/api/manage/lessons/{id}/quiz", quiz.DeepClone());
        }

        var chapters = (await GetAsync(app, CoursePath))["chapters"]!.AsArray();
        var imported = chapters.Where(c => ((string)c!["title"]!).StartsWith("Chương mẫu"))
            .SelectMany(c => c!["lessons"]!.AsArray()).Select(l => (string)l!["id"]!).ToList();
        Assert.Equal(3, imported.Count);
        for (var i = 0; i < imported.Count; i++)
            Assert.Equal(await DescribeAsync(app, byHand[i]), await DescribeAsync(app, imported[i]));

        // Saving again with the version that was loaded.
        foreach (var part in new[] { "words", "quiz" })
        {
            var path = $"/api/manage/lessons/{imported[1]}/{part}";
            var saved = await SendAsync(HttpMethod.Put, path, await GetAsync(app, path));
            Assert.Equal(2, (int)saved["version"]!);
        }
        await SendAsync(HttpMethod.Put, $"/api/manage/lessons/{imported[1]}", new JsonObject
        {
            ["chapterId"] = chapters.Single(c => (string)c!["title"]! == "Chương mẫu 1: Làm quen")!["id"]!.DeepClone(),
            ["title"] = "Renamed", ["orderIndex"] = 2,
        });
    }

    /// <summary>All that is stored for a lesson, without ids, dates and its place.</summary>
    private static Task<string> DescribeAsync(WebApplication app, string lessonId) => QueryAsync(app, async db =>
    {
        var id = Guid.Parse(lessonId);
        var lesson = await db.Lessons.SingleAsync(l => l.Id == id);
        var set = await db.LessonWordSets.SingleOrDefaultAsync(s => s.LessonId == id);
        var words = await db.LessonWords.Where(w => w.LessonId == id).OrderBy(w => w.OrderIndex).ToListAsync();
        var quiz = await db.Quizzes.SingleOrDefaultAsync(q => q.LessonId == id);
        var questions = await db.QuizQuestions.Include(q => q.Passage).Where(q => q.Quiz.LessonId == id).OrderBy(q => q.OrderIndex).ToListAsync();
        return System.Text.Json.JsonSerializer.Serialize(new
        {
            lesson.Title, lesson.ContentMarkdown, lesson.VideoUrl,
            WordsVersion = set?.Version,
            Words = words.Select(w => new { w.OrderIndex, w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example }),
            QuizVersion = quiz?.Version, quiz?.PassPercent, quiz?.TimeLimitMinutes,
            Questions = questions.Select(q => new
            {
                q.OrderIndex, q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation, q.WordText,
                q.Passage?.Title, q.Passage?.Content, q.Passage?.Source,
            }),
        });
    });

    [Fact]
    public async Task EmptyWordList_LeavesTheLessonAsIfNeverSaved()
    {
        await using var app = await StartAsync();
        var lesson = Lesson();
        lesson["words"] = new JsonArray();
        await ImportAsync(app, FileOf(Chapter("New", lesson)));
        Assert.Equal(0, await QueryAsync(app, db => db.LessonWordSets.CountAsync()));
    }

    [Fact]
    public async Task OneErrorAtTheEnd_SavesNothing_AndSaysWhere()
    {
        await using var app = await StartAsync();
        var before = await CountsAsync(app);
        var file = Sample();
        var last = file["chapters"]![1]!["lessons"]![0]!["quiz"]!["questions"]!.AsArray();
        last[2]!["answers"] = new JsonArray("not an option");

        var errors = await ErrorsAsync(await ImportAsync(app, file));

        Assert.Equal("chapters[1].Lessons[0].Quiz.Questions[2].Answers", Assert.Single(errors).Key);
        Assert.Equal(["Đáp án phải là một trong các lựa chọn."], errors.Single().Value);
        Assert.Equal(before, await CountsAsync(app));
    }

    [Fact]
    public async Task ErrorFoundWhileAdding_SavesNothing()
    {
        await using var app = await StartAsync();
        var before = await CountsAsync(app);
        var file = Sample();
        file["chapters"]![1]!["lessons"]![0]!["quiz"]!["questions"]![4]!["id"] = Guid.NewGuid();
        Assert.Equal(HttpStatusCode.BadRequest, (await ImportAsync(app, file)).StatusCode);
        Assert.Equal(before, await CountsAsync(app));
    }

    private class CountingSaves : SaveChangesInterceptor
    {
        public int Count { get; private set; }

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            Count++;
            return ValueTask.FromResult(result);
        }
    }

    [Fact]
    public async Task Import_SavesOnce()
    {
        var saves = new CountingSaves();
        await using var db = TestDb.CreateEmpty(saves);
        var course = new Course { OwnerId = SeedIds.Author, Slug = "c", Title = "C" };
        db.Courses.Add(course);
        await db.SaveChangesAsync();
        var service = new CourseManageService(db, FakeCurrentUser.Author, new CourseService(db, FakeCurrentUser.Author));
        var quiz = new UpsertQuizRequest([new(null, QuizQuestionType.TypedAnswer, "P", null, null, ["a"], null)]);
        var lesson = new ImportLessonRequest("L", null, null, [new UpsertLessonWordRequest("a", null, null, "b", null)], quiz);

        var before = saves.Count;
        await service.ImportChaptersAsync(course.Id, new([new("One", [lesson, lesson]), new("Two", [lesson])]), CancellationToken.None);

        Assert.Equal(1, saves.Count - before);
        // The first chapter of an empty course.
        Assert.Equal([1, 2], await db.Chapters.OrderBy(c => c.OrderIndex).Select(c => c.OrderIndex).ToListAsync());
    }

    [Fact]
    public async Task OnlyOwnerAndAdminCanImport()
    {
        await using var app = await StartAsync();
        var before = await CountsAsync(app);
        async Task<HttpStatusCode> StatusAsync(Guid? userId, string path) =>
            (await TestApi.SendAsync(app, userId, HttpMethod.Post, path, FileOf(Chapter("New", Lesson())))).StatusCode;

        Assert.Equal(HttpStatusCode.Unauthorized, await StatusAsync(null, ImportPath));
        Assert.Equal(HttpStatusCode.Forbidden, await StatusAsync(SeedIds.Learner, ImportPath));
        Assert.Equal(HttpStatusCode.Forbidden, await StatusAsync(SeedIds.Author2, ImportPath));
        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(SeedIds.Admin, $"/api/manage/courses/{Guid.NewGuid()}/chapters/import"));
        Assert.Equal(before, await CountsAsync(app));
        Assert.Equal(HttpStatusCode.Created, await StatusAsync(SeedIds.Admin, ImportPath));
    }

    [Fact]
    public async Task TitleTheCourseHas_Is409WithTheTitle_SoImportingTwiceAddsNothing()
    {
        await using var app = await StartAsync();
        Assert.Equal(HttpStatusCode.Created, (await ImportAsync(app, FileOf(Chapter("Cha\u0300o  hỏi", Lesson()), Chapter("Other", Lesson())))).StatusCode);
        var before = await CountsAsync(app);

        // Case, spaces, invisible characters and how accents are composed do not matter.
        var response = await ImportAsync(app, FileOf(Chapter("New", Lesson()), Chapter(" CHÀO\u200B HỎI ", Lesson())));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var detail = (string)(await response.Content.ReadFromJsonAsync<JsonNode>())!["detail"]!;
        Assert.Contains("\"CHÀO\u200B HỎI\"", detail);
        Assert.DoesNotContain("New", detail);
        Assert.Equal(before, await CountsAsync(app));
    }

    [Fact]
    public async Task SameTitleInAnotherCourse_IsFine()
    {
        await using var app = await StartAsync();
        var title = await QueryAsync(app, db => db.Chapters.Where(c => c.Id == SeedIds.PythonChapter1).Select(c => c.Title).SingleAsync());
        await QueryAsync(app, async db =>
        {
            db.Chapters.RemoveRange(db.Chapters.Where(c => c.CourseId == SeedIds.CppCourse));
            return await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.Created, (await ImportAsync(app, FileOf(Chapter(title, Lesson())))).StatusCode);
    }

    [Fact]
    public async Task RepeatedTitleInTheFile_NamesTheTitle_NextToOtherErrors()
    {
        await using var app = await StartAsync();
        var errors = await ErrorsAsync(await ImportAsync(app, FileOf(Chapter("Một", Lesson("")), Chapter("Hai", Lesson()), Chapter(" một ", Lesson()))));
        Assert.Equal(["Tên chương \"một\" trùng với chương 1."], errors["chapters[2].Title"]);
        Assert.Equal(["Vui lòng nhập tên bài học."], errors["chapters[0].Lessons[0].Title"]);
        Assert.Equal(2, errors.Count);
    }

    public static TheoryData<int, int, string?> Sizes => new()
    {
        { 0, 0, "Cần có ít nhất một chương." },
        { 20, 10, null },
        { 21, 1, "Mỗi lần nhập tối đa 20 chương, file này có 21 chương." },
        { 2, 100, null },
        { 1, 101, "Mỗi chương tối đa 100 bài, chương 1 có 101 bài." },
        { 3, 67, "Mỗi lần nhập tối đa 200 bài, file này có 201 bài." },
    };

    /// <summary>Beyond a limit there is one error, although every chapter and lesson here has errors of its own.</summary>
    [Theory]
    [MemberData(nameof(Sizes))]
    public async Task LimitsSize_WithOneError(int chapters, int lessons, string? message)
    {
        await using var app = await StartAsync();
        var isTooLarge = message is not null;
        var file = FileOf(Enumerable.Range(1, chapters).Select(c => (JsonNode?)Chapter(
            isTooLarge ? null : $"Chapter {c}",
            Enumerable.Range(1, lessons).Select(_ => (JsonNode?)Lesson(isTooLarge ? null : "Lesson")).ToArray())).ToArray());

        var response = await ImportAsync(app, file);

        if (message is null)
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            return;
        }
        var error = Assert.Single(await ErrorsAsync(response));
        Assert.Equal(("chapters", message), (error.Key, Assert.Single(error.Value)));
    }

    [Fact]
    public async Task NullAnywhere_Is400()
    {
        await using var app = await StartAsync();
        var before = await CountsAsync(app);
        static JsonObject With(string name, JsonNode? value)
        {
            var lesson = Lesson();
            lesson[name] = value;
            return FileOf(Chapter("New", lesson));
        }
        static JsonObject Quiz(string name, JsonNode? value) =>
            With("quiz", new JsonObject { ["questions"] = new JsonArray(Question()), [name] = value });
        static JsonObject InQuestion(string name)
        {
            var question = Question();
            question[name] = null;
            return Quiz("questions", new JsonArray(question));
        }

        var files = new Dictionary<string, JsonObject>
        {
            ["chapters"] = new() { ["chapters"] = null },
            ["chapter"] = FileOf((JsonNode?)null),
            ["chapter title"] = FileOf(Chapter(null, Lesson())),
            ["lessons"] = FileOf(new JsonObject { ["title"] = "New", ["lessons"] = null }),
            ["no lessons"] = FileOf(Chapter("New")),
            ["lesson"] = FileOf(Chapter("New", (JsonNode?)null)),
            ["lesson title"] = With("title", null),
            ["word"] = With("words", new JsonArray((JsonNode?)null)),
            ["word text"] = With("words", new JsonArray(new JsonObject { ["text"] = null, ["meaningVi"] = "x" })),
            ["word meaning"] = With("words", new JsonArray(new JsonObject { ["text"] = "x", ["meaningVi"] = null })),
            ["questions"] = Quiz("questions", null),
            ["question"] = Quiz("questions", new JsonArray((JsonNode?)null)),
            ["pass percent"] = Quiz("passPercent", null),
            ["passage"] = Quiz("passages", new JsonArray((JsonNode?)null)),
            ["passage content"] = Quiz("passages", new JsonArray(new JsonObject { ["content"] = null })),
            ["type"] = InQuestion("type"),
            ["prompt"] = InQuestion("prompt"),
            ["options"] = InQuestion("options"),
            ["answers"] = InQuestion("answers"),
        };
        foreach (var (name, file) in files)
            Assert.True((await ImportAsync(app, file)).StatusCode == HttpStatusCode.BadRequest, name);
        Assert.Equal(before, await CountsAsync(app));

        // What the file may leave out may also be null.
        foreach (var file in new[] { With("words", null), With("quiz", null), With("contentMarkdown", null), With("videoUrl", null), Quiz("passages", null), Quiz("timeLimitMinutes", null) })
        {
            file["chapters"]![0]!["title"] = Guid.NewGuid().ToString();
            Assert.Equal(HttpStatusCode.Created, (await ImportAsync(app, file)).StatusCode);
        }
    }

    /// <summary>PostgreSQL cannot store \0. Where the file has it must be said, for the editors too.</summary>
    [Fact]
    public async Task NullCharacter_IsReportedInEveryText()
    {
        await using var app = await StartAsync();
        const string Bad = "a\0b";
        var question = new JsonObject
        {
            ["type"] = "SingleChoice", ["prompt"] = Bad, ["audioText"] = Bad, ["options"] = new JsonArray(Bad, "b"),
            ["answers"] = new JsonArray(Bad), ["explanation"] = Bad, ["wordText"] = Bad, ["passageIndex"] = 0,
        };
        var lesson = new JsonObject
        {
            ["title"] = Bad, ["contentMarkdown"] = Bad, ["videoUrl"] = Bad,
            ["words"] = new JsonArray(new JsonObject { ["text"] = "x", ["meaningVi"] = Bad }),
            ["quiz"] = new JsonObject
            {
                ["questions"] = new JsonArray(question),
                ["passages"] = new JsonArray(new JsonObject { ["title"] = Bad, ["content"] = Bad, ["source"] = Bad }),
            },
        };
        const string L = "chapters[0].Lessons[0]", Q = $"{L}.Quiz.Questions[0]", P = $"{L}.Quiz.Passages[0]";

        var errors = await ErrorsAsync(await ImportAsync(app, FileOf(Chapter(Bad, lesson))));

        Assert.Equal(
            new[]
            {
                "chapters[0].Title", $"{L}.Title", $"{L}.ContentMarkdown", $"{L}.VideoUrl", $"{L}.Words[0]",
                $"{Q}.Prompt", $"{Q}.AudioText", $"{Q}.Options", $"{Q}.Answers", $"{Q}.Explanation", $"{Q}.WordText",
                $"{P}.Title", $"{P}.Content", $"{P}.Source",
            }.Order(),
            errors.Keys.Order());
        Assert.All(errors.Values, messages => Assert.Contains("ký tự không hợp lệ", Assert.Single(messages)));
    }

    [Fact]
    public async Task TooLargeBody_Is413InVietnamese()
    {
        await using var app = await StartAsync();
        var lesson = Lesson();
        lesson["contentMarkdown"] = new StringBuilder().Append('x', 5 * 1024 * 1024).ToString();
        var response = await ImportAsync(app, FileOf(Chapter("New", lesson)));
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal("Dữ liệu gửi lên quá lớn.", (string)(await response.Content.ReadFromJsonAsync<JsonNode>())!["detail"]!);
    }
}
