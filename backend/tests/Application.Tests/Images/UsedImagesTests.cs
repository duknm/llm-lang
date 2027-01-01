// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm ca câu trả lời của lượt làm lại câu sai
// 2026-12-30: thêm ca quiz của bài về nhà
// 2026-12-30: tạo file, hình nằm ở cột nào cũng được tìm thấy; chỉ Admin xem được

using System.Net;
using System.Text.Json.Nodes;
using Llm.Application.Images;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;
using Llm.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Images;

public class UsedImagesTests
{
    private const string Path = "/api/admin/images/used";

    private static string Name(int n, string extension = "png") => $"{n:x32}.{extension}";
    private static string Picture(int n) => $"Trước ![hình](/images/{Name(n)}) sau";

    private static async Task<AppDbContext> CreateAsync(Action<Quiz, QuizAttemptAnswer> change)
    {
        var db = await TestDb.CreateSeededAsync();
        var lessonId = await db.Lessons.Select(l => l.Id).FirstAsync(id => !db.Quizzes.Any(q => q.LessonId == id));
        var question = new QuizQuestion { Prompt = "Câu hỏi", Options = ["A", "B"], Answers = ["A"] };
        var quiz = new Quiz { LessonId = lessonId, Questions = [question] };
        var answer = new QuizAttemptAnswer { Prompt = "Câu hỏi", GivenAnswer = "A" };
        change(quiz, answer);
        db.Quizzes.Add(quiz);
        db.QuizAttempts.Add(new QuizAttempt { Quiz = quiz, UserId = SeedIds.Learner, Answers = [answer] });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return db;
    }

    private static async Task<IReadOnlyList<string>> GetAsync(AppDbContext db) =>
        (await new ImageService(db).GetUsedAsync(CancellationToken.None)).Names;

    public static TheoryData<string, Action<Quiz, QuizAttemptAnswer>> QuizColumns => new()
    {
        { "prompt", (quiz, _) => quiz.Questions[0].Prompt = Picture(1) },
        { "options", (quiz, _) => quiz.Questions[0].Options = ["A", Picture(1)] },
        { "answers", (quiz, _) => quiz.Questions[0].Answers = ["A", Picture(1)] },
        { "explanation", (quiz, _) => quiz.Questions[0].Explanation = Picture(1) },
        { "passage title", (quiz, _) => quiz.Questions[0].Passage = new QuizPassage { Quiz = quiz, Title = Picture(1), Content = "Bài đọc" } },
        { "passage content", (quiz, _) => quiz.Questions[0].Passage = new QuizPassage { Quiz = quiz, Content = Picture(1) } },
        { "old prompt", (_, answer) => answer.Prompt = Picture(1) },
        { "old answer", (_, answer) => answer.GivenAnswer = Picture(1) },
    };

    [Theory]
    [MemberData(nameof(QuizColumns))]
    public async Task Finds_a_picture_that_only_one_column_of_a_quiz_has(string column, Action<Quiz, QuizAttemptAnswer> change)
    {
        await using var db = await CreateAsync(change);
        Assert.True((await GetAsync(db)).SequenceEqual([Name(1)]), column);
    }

    [Fact]
    public async Task Finds_a_picture_that_only_the_quiz_of_a_homework_has()
    {
        await using var db = await CreateAsync((_, _) => { });
        db.Assignments.Add(new Assignment
        {
            CourseId = await db.Courses.Select(c => c.Id).FirstAsync(),
            Title = "Bài về nhà",
            DueAt = new DateTime(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc),
            Quiz = new Quiz { Questions = [new QuizQuestion { Prompt = Picture(1), Options = ["A", "B"], Answers = ["A"] }] },
        });
        await db.SaveChangesAsync();
        Assert.Equal([Name(1)], await GetAsync(db));
    }

    [Fact]
    public async Task Finds_a_picture_that_only_an_answer_in_the_mistake_book_has()
    {
        await using var db = await CreateAsync((_, _) => { });
        var question = await db.QuizQuestions.FirstAsync(q => q.Prompt == "Câu hỏi");
        db.MistakeAnswers.Add(new MistakeAnswer { UserId = SeedIds.Learner, QuestionId = question.Id, Prompt = question.Prompt, GivenAnswer = Picture(1) });
        await db.SaveChangesAsync();
        Assert.Equal([Name(1)], await GetAsync(db));
    }

    [Fact]
    public async Task Finds_every_picture_of_a_lesson_once_however_it_is_written()
    {
        await using var db = await CreateAsync((_, _) => { });
        var lesson = await db.Lessons.FirstAsync();
        lesson.ContentMarkdown = $"""
            ![a](/images/{Name(2)})![b](/images/{Name(1, "webp")}) và lại ![c](/images/{Name(2)} "Tiêu đề")
            <https://web.test/images/{Name(3, "jpg")}>
            ![ngoài](https://other.test/images/photo.png) ![sai](/images/{Name(4, "gif")}) ![hoa](/images/{Name(171).ToUpperInvariant()})
            """;
        await db.SaveChangesAsync();
        Assert.Equal([Name(1, "webp"), Name(2), Name(3, "jpg")], await GetAsync(db));
    }

    [Fact]
    public async Task Only_an_admin_may_ask()
    {
        await using var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            (await db.Lessons.FirstAsync()).ContentMarkdown = Picture(1);
            await db.SaveChangesAsync();
        });
        foreach (var (user, status) in new (Guid?, HttpStatusCode)[]
        {
            (null, HttpStatusCode.Unauthorized),
            (SeedIds.Learner, HttpStatusCode.Forbidden),
            (SeedIds.Author, HttpStatusCode.Forbidden),
        })
        {
            using var refused = await TestApi.SendAsync(app, user, HttpMethod.Get, Path);
            Assert.Equal(status, refused.StatusCode);
        }

        using var response = await TestApi.SendAsync(app, SeedIds.Admin, HttpMethod.Get, Path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        // The Function reads exactly this.
        Assert.Equal($$"""{"names":["{{Name(1)}}"]}""", await response.Content.ReadAsStringAsync());
    }
}
