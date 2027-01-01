// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, ghép đề: nguồn câu, câu trùng, quyền, số truy vấn, JSON, từ lúc ghép tới sổ câu sai

using System.Net;
using System.Text.Json;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Mistakes;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Quizzes.Validators;
using Llm.Application.Tests.Assignments;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Llm.Application.Tests.Assignments.HomeworkClass;

namespace Llm.Application.Tests.Quizzes;

/// <summary>
/// The first lesson of HomeworkClass has two questions with a passage and one without; "A" is right. Other lessons get
/// their quiz from the test.
/// </summary>
public class QuizMixServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly Guid Lesson2 = SeedIds.CppLesson2;

    private static QuizMixService Service(AppDbContext db, FakeCurrentUser? user = null, int seed = 1) =>
        new(db, user ?? FakeCurrentUser.Author, new CourseProgressService(db, user ?? FakeCurrentUser.Author), new Random(seed));

    private static QuizMixRequest From(Guid lessonId, int count) => new([new QuizMixPick(null, lessonId, count)], null, false, false, null, 20, null);

    private static async Task<QuizMixResponse> MixAsync(HomeworkClass home, QuizMixRequest request, int seed = 1)
    {
        await using var db = home.Db();
        return await Service(db, seed: seed).MixAsync(CourseId, request, Ct);
    }

    private static UpsertQuizQuestionRequest Typed(string prompt, string? audio = null, int? passage = null) =>
        new(null, QuizQuestionType.TypedAnswer, prompt, audio, null, ["x", "y"], null, null, passage);

    private static async Task SaveAsync(HomeworkClass home, Guid lessonId, IReadOnlyList<UpsertQuizQuestionRequest> questions, params UpsertQuizPassageRequest[] passages)
    {
        await using var db = home.Db();
        await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(lessonId, new UpsertQuizRequest(questions, 50, null, passages), Ct);
    }

    private static async Task<Guid> ChapterOfAsync(HomeworkClass home, Guid lessonId)
    {
        await using var db = home.Db();
        return await db.Lessons.Where(l => l.Id == lessonId).Select(l => l.ChapterId).SingleAsync(Ct);
    }

    private static (int, MixShortfall?)[] Counts(QuizMixResponse mix) => mix.Picks.Select(p => (p.TakenCount, p.Shortfall)).ToArray();

    [Fact]
    public async Task Gives_complete_copies_in_the_order_of_the_course()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2, [Typed("Second lesson", "Listen")]);
        var mix = await MixAsync(home, new([new(await ChapterOfAsync(home, LessonId), null, 4)], null, false, false, null, 20, null));

        Assert.Equal([(4, null)], Counts(mix));
        Assert.Equal(["LessonPrompt 1", "LessonPrompt 2", "LessonPrompt 3", "Second lesson"], mix.Questions.Select(q => q.Prompt));
        Assert.Equal([LessonId, LessonId, LessonId, Lesson2], mix.Questions.Select(q => q.LessonId));
        Assert.Equal([0, 0, null, null], mix.Questions.Select(q => q.PassageIndex));
        Assert.Equal(new QuizMixPassageResponse("Title", "Passage", "Source"), Assert.Single(mix.Passages));
        var first = mix.Questions[0];
        Assert.Equal((QuizQuestionType.SingleChoice, "SecretExplanation1", "SecretWord1"), (first.Type, first.Explanation, first.WordText));
        Assert.Equal(["A", "B", "C"], first.Options);
        Assert.Equal(["A"], first.Answers);
        Assert.Equal("Listen", mix.Questions[3].AudioText);
    }

    [Fact]
    public async Task Can_shuffle_but_keeps_a_passage_together()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2, Enumerable.Range(1, 4).Select(i => Typed($"T{i}")).ToList());
        var request = new QuizMixRequest([new(null, LessonId, 3), new(null, Lesson2, 4)], null, false, true, null, 20, null);
        var orders = new HashSet<string>();
        for (var seed = 0; seed < 20; seed++)
        {
            var prompts = (await MixAsync(home, request, seed)).Questions.Select(q => q.Prompt).ToList();
            Assert.Equal(7, prompts.Distinct().Count());
            Assert.Equal(1, prompts.IndexOf("LessonPrompt 2") - prompts.IndexOf("LessonPrompt 1"));
            orders.Add(string.Join("|", prompts));
        }
        Assert.True(orders.Count > 10);
    }

    [Fact]
    public async Task Takes_only_from_the_lessons_of_this_course_and_not_the_one_being_edited()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2, [Typed("Second lesson")]);
        // Homework is no source, and neither is another course of the same author.
        await home.GiveAsync();
        await using var db = home.Db();
        var python = await db.Lessons.Where(l => l.ChapterId == SeedIds.PythonChapter1).FirstAsync(Ct);
        await SaveAsync(home, python.Id, [Typed("Other course")]);

        var chapterId = await ChapterOfAsync(home, LessonId);
        var request = new QuizMixRequest([new(chapterId, null, 50), new(null, python.Id, 1), new(Guid.NewGuid(), null, 1)], null, false, false, null, 20, null);
        var all = await MixAsync(home, request);
        Assert.Equal([(4, MixShortfall.NotEnough), (0, MixShortfall.SourceGone), (0, MixShortfall.SourceGone)], Counts(all));
        Assert.Equal(4, all.Questions.Count);

        var others = await MixAsync(home, request with { ExceptLessonId = LessonId });
        Assert.Equal(["Second lesson"], others.Questions.Select(q => q.Prompt));
    }

    [Fact]
    public async Task Takes_a_passage_only_when_all_its_questions_are_of_the_wanted_types()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2,
            [
                Typed("Mixed 1", passage: 0), new(null, QuizQuestionType.NumberAnswer, "Mixed 2", null, null, ["1"], null, null, 0),
                Typed("Typed 1", passage: 1), Typed("Typed 2", passage: 1), Typed("Alone"),
            ],
            new(null, null, "One", null), new(null, null, "Two", null));

        async Task<string[]> PromptsAsync(params QuizQuestionType[] types) =>
            (await MixAsync(home, From(Lesson2, 10) with { Types = types })).Questions.Select(q => q.Prompt).ToArray();
        Assert.Equal(["Typed 1", "Typed 2", "Alone"], await PromptsAsync(QuizQuestionType.TypedAnswer));
        Assert.Equal(5, (await PromptsAsync(QuizQuestionType.TypedAnswer, QuizQuestionType.NumberAnswer)).Length);
        Assert.Empty(await PromptsAsync(QuizQuestionType.SingleChoice));

        // The page counts by the same rule.
        await using var db = home.Db();
        var groups = (await new CourseProgressService(db, FakeCurrentUser.Author).GetQuizzesAsync(CourseId, Ct)).Quizzes
            .Single(q => q.LessonId == Lesson2).QuestionGroups;
        Assert.Equal(
            ["False 1 TypedAnswer", "True 2 TypedAnswer", "True 2 TypedAnswer,NumberAnswer"],
            groups.Select(g => $"{g.IsPassage} {g.Count} {string.Join(",", g.Types)}").Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Finds_copies_in_the_draft_however_they_were_typed()
    {
        var home = await CreateAsync();
        // Saved as one composed letter, and sent back below as a letter with a mark.
        await SaveAsync(home, Lesson2, [Typed("Caf\u00e9", "Listen"), Typed("Other"), Typed("Read 1", passage: 0)], new UpsertQuizPassageRequest(null, "T", "Text", null));
        QuizMixAvoidQuestion Draft(string prompt, string? audio = null, IReadOnlyList<string?>? options = null, int? passage = null) =>
            new(QuizQuestionType.TypedAnswer, prompt, audio, options, [" x", "y "], passage);
        Task<QuizMixResponse> AvoidingAsync(params QuizMixAvoidQuestion[] questions) =>
            MixAsync(home, From(Lesson2, 3) with { Avoid = new(questions, [new(" T ", " Text\n")]) });

        Assert.Equal(["Other", "Read 1"], (await AvoidingAsync(Draft("  Cafe\u0301 ", " Listen "))).Questions.Select(q => q.Prompt));
        Assert.Equal(["Caf\u00e9", "Read 1"], (await AvoidingAsync(Draft("Other", "  ", []))).Questions.Select(q => q.Prompt));
        Assert.Equal(["Caf\u00e9", "Other"], (await AvoidingAsync(Draft("Read 1", passage: 0))).Questions.Select(q => q.Prompt));
        // Not the same: without its passage, without the audio. And unfinished ones, which do no harm.
        var unfinished = new QuizMixAvoidQuestion(null, null, null, [null, "a"], null, 7);
        Assert.Equal(3, (await AvoidingAsync(Draft("Read 1"), Draft("Caf\u00e9"), unfinished, unfinished with { Type = QuizQuestionType.SingleChoice })).Questions.Count);
    }

    [Fact]
    public async Task Takes_a_question_of_two_lessons_once_and_of_one_passage_too()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2, [Typed("Twice", passage: 0), Typed("Twice", passage: 0), Typed("Once")], new UpsertQuizPassageRequest(null, null, "P", null));
        await using (var db = home.Db())
        {
            var third = await db.Lessons.Where(l => l.Chapter.CourseId == CourseId && l.Id != LessonId && l.Id != Lesson2).Select(l => l.Id).FirstAsync(Ct);
            await SaveAsync(home, third, [Typed("Once")]);
            var mix = await MixAsync(home, new([new(null, Lesson2, 3), new(null, third, 1)], null, false, false, null, 20, null));
            Assert.Equal(["Once", "Twice"], mix.Questions.Select(q => q.Prompt).Order());
        }
    }

    [Fact]
    public async Task Prefers_what_the_class_got_wrong_by_the_current_prompt_and_the_latest_attempt()
    {
        var home = await CreateAsync();
        await SaveAsync(home, Lesson2, Enumerable.Range(1, 5).Select(i => Typed($"T{i}")).ToList());
        await using (var db = home.Db())
        {
            (await db.Courses.SingleAsync(c => c.Id == CourseId, Ct)).SequentialLock = false;
            await db.SaveChangesAsync(Ct);
        }
        async Task SubmitAsync(Guid userId, params string[] answers)
        {
            await using var db = home.Db();
            var ids = await db.QuizQuestions.Where(q => q.Quiz.LessonId == Lesson2).OrderBy(q => q.OrderIndex).Select(q => q.Id).ToListAsync(Ct);
            var lessons = new LessonService(db, new FakeCurrentUser(userId, UserRole.Learner));
            await new QuizService(db, lessons, home.Clock).SubmitAsync(Lesson2, new(ids.Zip(answers, (id, a) => new SubmitQuizAnswer(id, a)).ToList()), Ct);
            home.Clock.Now += TimeSpan.FromMinutes(1);
        }
        // Only the latest of the two counts, so everybody knows T1 by now.
        await SubmitAsync(Learner, "no", "x", "x", "x", "x");
        await SubmitAsync(Learner, "x", "no", "x", "no", "no");
        await SubmitAsync(Minh, "x", "no", "x", "x", "no");
        await using (var db = home.Db())
        {
            // T5 asks something else now.
            (await db.QuizQuestions.SingleAsync(q => q.Prompt == "T5", Ct)).Prompt = "New";
            await db.SaveChangesAsync(Ct);
        }

        async Task<string[]> TakeAsync(int count, int seed) =>
            (await MixAsync(home, From(Lesson2, count) with { PrefersMissed = true }, seed)).Questions.Select(q => q.Prompt).ToArray();
        for (var seed = 0; seed < 10; seed++)
        {
            Assert.Equal(["T2"], await TakeAsync(1, seed));
            Assert.Equal(["T2", "T4"], await TakeAsync(2, seed));
            Assert.Equal(["T1", "T2", "T3", "T4"], await TakeAsync(4, seed));
            Assert.Equal(5, (await TakeAsync(5, seed)).Length);
        }
    }

    [Fact]
    public async Task Only_who_can_edit_the_course_may_take_from_it()
    {
        var home = await CreateAsync();
        await using var db = home.Db();
        foreach (var user in new[] { FakeCurrentUser.Learner, FakeCurrentUser.Author2 })
            await Assert.ThrowsAsync<ForbiddenException>(() => Service(db, user).MixAsync(CourseId, From(LessonId, 1), Ct));
        await Assert.ThrowsAsync<UnauthorizedException>(() => Service(db, FakeCurrentUser.Guest).MixAsync(CourseId, From(LessonId, 1), Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).MixAsync(Guid.NewGuid(), From(LessonId, 1), Ct));
        Assert.Single((await Service(db, FakeCurrentUser.Admin).MixAsync(CourseId, From(LessonId, 1), Ct)).Questions);
    }

    [Fact]
    public async Task A_mixed_exam_is_given_taken_and_its_wrong_answers_join_the_original_in_the_book()
    {
        var home = await CreateAsync();
        var mix = await MixAsync(home, From(LessonId, 3));
        var id = await home.GiveAsync(form => form with { SourceLessonId = null });
        await using (var db = home.Db())
        {
            await new QuizManageService(db, FakeCurrentUser.Author).SaveOfAssignmentAsync(id, new UpsertQuizRequest(
                mix.Questions.Select(q => new UpsertQuizQuestionRequest(
                    null, q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation, q.WordText, q.PassageIndex)).ToList(),
                50, null, mix.Passages.Select(p => new UpsertQuizPassageRequest(null, p.Title, p.Content, p.Source)).ToList()), Ct);
        }
        await using (var db = home.Db())
            await home.Teacher(db).AssignAsync(id, Ct);
        await home.SubmitAsync(id, Learner, "BAB");
        Assert.Equal(1, (await home.ResultsAsync(id)).SubmittedLearners);

        await using (var db = home.Db())
        {
            // The same questions wrong again, where they come from.
            var ids = await db.QuizQuestions.Where(q => q.Quiz.LessonId == LessonId).OrderBy(q => q.OrderIndex).Select(q => q.Id).ToListAsync(Ct);
            var user = new FakeCurrentUser(Learner, UserRole.Learner);
            await new QuizService(db, new LessonService(db, user), home.Clock)
                .SubmitAsync(LessonId, new(ids.Zip("BAB", (q, a) => new SubmitQuizAnswer(q, a.ToString())).ToList()), Ct);
            var book = await new MistakeService(db, user, home.Clock).GetAsync(Ct);
            Assert.Equal(["LessonPrompt 1", "LessonPrompt 3"], book.Items.Select(i => i.Prompt).Order());
        }
    }

    // Over HTTP

    private static object Body(object? picks = null, object? types = null, int room = 20, object? avoid = null) => new
    {
        picks = picks ?? new[] { new { lessonId = SeedIds.CppLesson1, count = 2 } },
        types, prefersMissed = true, isShuffled = false, exceptLessonId = (Guid?)null, passageRoom = room, avoid,
    };

    [Fact]
    public async Task Sends_and_reads_what_the_frontend_expects()
    {
        await using var app = await TestApi.StartAsync();
        await TestApi.SeedAsync(app, async db =>
        {
            db.Quizzes.Add(new Quiz
            {
                LessonId = SeedIds.CppLesson1,
                Questions = [new() { OrderIndex = 1, Prompt = "P", Options = ["A", "B"], Answers = ["A"] }],
            });
            await db.SaveChangesAsync(Ct);
        });
        var path = $"/api/manage/courses/{SeedIds.CppCourse}/quiz-mix";
        async Task<(HttpStatusCode, string)> SendAsync(Guid? user, object body, string? to = null)
        {
            using var response = await TestApi.SendAsync(app, user, HttpMethod.Post, to ?? path, body);
            return (response.StatusCode, await response.Content.ReadAsStringAsync(Ct));
        }

        // What is being written: an empty question, one option, and a type on its own.
        var unfinished = new
        {
            questions = new object[]
            {
                new { type = "SingleChoice", prompt = "", audioText = "", options = new[] { "" }, answers = Array.Empty<string>() },
                new { type = "TypedAnswer" }, new { },
            },
            passages = new object[] { new { title = "", content = "" } },
        };
        var (status, text) = await SendAsync(SeedIds.Author, Body(types: new[] { "SingleChoice" }, avoid: unfinished));
        Assert.Equal(HttpStatusCode.OK, status);
        var json = JsonDocument.Parse(text).RootElement;
        static string[] Names(JsonElement e) => e.EnumerateObject().Select(p => p.Name).ToArray();
        Assert.Equal(["questions", "passages", "picks"], Names(json));
        Assert.Equal(
            ["lessonId", "type", "prompt", "audioText", "options", "answers", "explanation", "wordText", "passageIndex"],
            Names(json.GetProperty("questions")[0]));
        Assert.Equal("""{"takenCount":1,"shortfall":"NotEnough"}""", json.GetProperty("picks")[0].GetRawText());

        var pick = new { lessonId = SeedIds.CppLesson1, count = 1 };
        foreach (var bad in new[]
        {
            Body(picks: Array.Empty<object>()), Body(picks: new object?[] { null }), Body(picks: new[] { new { count = 1 } }),
            Body(picks: new[] { new { lessonId = SeedIds.CppLesson1, chapterId = SeedIds.CppLesson1, count = 1 } }),
            Body(picks: new[] { pick with { count = 0 } }), Body(picks: new[] { pick with { count = 60 }, pick with { count = 41 } }),
            Body(types: Array.Empty<string>()), Body(room: -1), Body(room: 21),
            Body(avoid: new { questions = Enumerable.Repeat(new { prompt = "a" }, QuizMixRequestValidator.MaxAvoidQuestions + 1) }),
            Body(avoid: new { passages = Enumerable.Repeat(new { content = "a" }, QuizMixRequestValidator.MaxAvoidPassages + 1) }),
            Body(avoid: new { questions = new[] { new { prompt = new string('a', 1001) } } }),
            Body(avoid: new { questions = new[] { new { prompt = "a\0" } } }),
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync(SeedIds.Author, bad)).Item1);

        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(null, Body())).Item1);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(SeedIds.Learner, Body())).Item1);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(SeedIds.Author2, Body())).Item1);
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(SeedIds.Author, Body(), $"/api/manage/courses/{Guid.NewGuid()}/quiz-mix")).Item1);
    }
}
