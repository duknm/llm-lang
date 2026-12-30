// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca câu trả lời bằng số
// 2026-12-29: theo hàm khởi tạo mới của QuizService; thêm test nộp lại cùng một mã và mã của người khác
// 2026-12-23: GET quiz không có WordText, nộp bài chụp lại WordText
// 2026-12-23: kết quả chấm có PassPercent
// 2026-12-23: tạo file

using System.Text.Json;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Llm.Application.Tests.Quizzes;

/// <summary>Uses the C++ course of the seed data: published, with sequential lock.</summary>
public class QuizServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static QuizService Service(AppDbContext db, FakeCurrentUser user) => new(db, new LessonService(db, user), TimeProvider.System);

    /// <summary>Two questions, pass at 80%: both must be right.</summary>
    private static async Task<Quiz> AddQuizAsync(AppDbContext db, Guid lessonId)
    {
        var quiz = new Quiz
        {
            LessonId = lessonId,
            Questions =
            [
                new QuizQuestion
                {
                    OrderIndex = 1, Type = QuizQuestionType.SingleChoice, Prompt = "Pick", AudioText = "nǐ",
                    Options = ["right", "wrong"], Answers = ["right"], Explanation = "SECRET-EXPLANATION",
                    WordText = "SECRET-WORD",
                },
                new QuizQuestion
                {
                    OrderIndex = 2, Type = QuizQuestionType.TypedAnswer, Prompt = "Type", Answers = ["SECRET-ANSWER"],
                },
            ],
        };
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        return quiz;
    }

    private static async Task<(AppDbContext Db, Quiz Quiz)> ArrangeAsync()
    {
        var db = await TestDb.CreateSeededAsync();
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        return (db, await AddQuizAsync(db, SeedIds.CppLesson1));
    }

    private static SubmitQuizRequest Answers(Quiz quiz, string? first, string? second) =>
        new([new(quiz.Questions[0].Id, first), new(quiz.Questions[1].Id, second)]);

    private static SubmitQuizRequest AllRight(Quiz quiz) => Answers(quiz, "right", "secret-answer");

    [Fact]
    public async Task Get_NeverContainsAnswersOrExplanations()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        var language = await TestDb.AddLanguageAsync(db);
        (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).LanguageId = language.Id;
        await db.SaveChangesAsync();

        var response = await Service(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, Ct);

        Assert.Equal(quiz.Questions.Select(q => q.Id), response.Questions.Select(q => q.Id));
        Assert.Equal(["right", "wrong"], response.Questions[0].Options);
        Assert.Equal("zh-CN", response.Language!.TtsLocale);
        var json = JsonSerializer.Serialize(response, JsonSerializerOptions.Web);
        Assert.DoesNotContain("SECRET", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("answers", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("explanation", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("wordText", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task NumberAnswer_IsGradedByValue_AndShowsItsAnswerOnlyAfterwards()
    {
        await using var db = await TestDb.CreateSeededAsync();
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        var question = new QuizQuestion { OrderIndex = 1, Type = QuizQuestionType.NumberAnswer, Prompt = "Half", Answers = ["271828/2"] };
        db.Quizzes.Add(new Quiz { LessonId = SeedIds.CppLesson1, Questions = [question] });
        await db.SaveChangesAsync();
        var service = Service(db, FakeCurrentUser.Learner);

        var quiz = await service.GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal(QuizQuestionType.NumberAnswer, quiz.Questions[0].Type);
        Assert.Empty(quiz.Questions[0].Options);
        Assert.DoesNotContain("271828", JsonSerializer.Serialize(quiz, JsonSerializerOptions.Web));

        async Task<QuizAnswerResult> SubmitAsync(string? given) =>
            (await service.SubmitAsync(SeedIds.CppLesson1, new([new(question.Id, given)]), Ct)).Results.Single();
        var right = await SubmitAsync("135.914");
        Assert.Equal((true, "135.914"), (right.IsCorrect, right.GivenAnswer));
        Assert.Equal(["271828/2"], right.CorrectAnswers);
        Assert.False((await SubmitAsync("135914 cm")).IsCorrect);
        Assert.False((await SubmitAsync(null)).IsCorrect);
    }

    [Fact]
    public async Task Get_ThrowsNotFound_WhenLessonHasNoQuiz()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<NotFoundException>(() =>
            Service(db, FakeCurrentUser.Admin).GetAsync(SeedIds.CppLesson1, Ct));
    }

    private static async Task AssertBothRoutesThrowAsync<T>(AppDbContext db, FakeCurrentUser user, Guid lessonId, Quiz quiz)
        where T : Exception
    {
        await Assert.ThrowsAsync<T>(() => Service(db, user).GetAsync(lessonId, Ct));
        await Assert.ThrowsAsync<T>(() => Service(db, user).SubmitAsync(lessonId, AllRight(quiz), Ct));
        Assert.Empty(await db.QuizAttempts.ToListAsync());
    }

    [Fact]
    public async Task DraftCourse_IsNotFound()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).Status = CourseStatus.Draft;
        await db.SaveChangesAsync();

        await AssertBothRoutesThrowAsync<NotFoundException>(db, FakeCurrentUser.Learner, SeedIds.CppLesson1, quiz);
        await AssertBothRoutesThrowAsync<NotFoundException>(db, FakeCurrentUser.Author2, SeedIds.CppLesson1, quiz);
    }

    [Fact]
    public async Task NotEnrolled_IsForbidden()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await AddQuizAsync(db, SeedIds.CppLesson1);

        await AssertBothRoutesThrowAsync<ForbiddenException>(db, FakeCurrentUser.Learner, SeedIds.CppLesson1, quiz);
        await AssertBothRoutesThrowAsync<ForbiddenException>(db, FakeCurrentUser.Author2, SeedIds.CppLesson1, quiz);
    }

    [Fact]
    public async Task LockedLesson_IsForbidden()
    {
        var (db, _) = await ArrangeAsync();
        await using var __ = db;
        var lockedQuiz = await AddQuizAsync(db, SeedIds.CppLesson2);

        await AssertBothRoutesThrowAsync<ForbiddenException>(db, FakeCurrentUser.Learner, SeedIds.CppLesson2, lockedQuiz);
    }

    [Fact]
    public async Task FailedAttempt_IsStored_WithoutProgress_AndRevealsAnswers()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;

        var result = await Service(db, FakeCurrentUser.Learner).SubmitAsync(SeedIds.CppLesson1, Answers(quiz, "right", null), Ct);

        Assert.Equal((1, 2, 50, 80, false), (result.CorrectCount, result.TotalCount, result.ScorePercent, result.PassPercent, result.Passed));
        Assert.Equal([true, false], result.Results.Select(r => r.IsCorrect));
        Assert.Equal("SECRET-EXPLANATION", result.Results[0].Explanation);
        Assert.Equal(["SECRET-ANSWER"], result.Results[1].CorrectAnswers);
        Assert.Empty(await db.LessonProgress.ToListAsync());

        var attempt = await db.QuizAttempts.AsNoTracking().Include(a => a.Answers).SingleAsync();
        Assert.False(attempt.Passed);
        Assert.Equal(["Pick", "Type"], attempt.Answers.Select(a => a.Prompt).Order());
        Assert.Equal([null, "SECRET-WORD"], attempt.Answers.Select(a => a.WordText).Order());
        Assert.Contains(attempt.Answers, a => a is { Prompt: "Pick", GivenAnswer: "right", IsCorrect: true });

        var lesson = await new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal((2, 80, 50), (lesson.Quiz!.QuestionCount, lesson.Quiz.PassPercent, lesson.Quiz.BestScorePercent));
    }

    [Fact]
    public async Task Passing_CompletesTheLesson_AndUnlocksTheNext()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;

        var result = await Service(db, FakeCurrentUser.Learner).SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);

        Assert.True(result.Passed);
        var lessons = new LessonService(db, FakeCurrentUser.Learner);
        Assert.True((await lessons.GetAsync(SeedIds.CppLesson1, Ct)).IsCompleted);
        Assert.Null((await lessons.GetAsync(SeedIds.CppLesson2, Ct)).Quiz);
    }

    [Fact]
    public async Task LaterFailure_KeepsTheLessonCompleted_AndTheBestScore()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        var service = Service(db, FakeCurrentUser.Learner);

        await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);
        await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);
        await service.SubmitAsync(SeedIds.CppLesson1, Answers(quiz, "", ""), Ct);

        Assert.Equal(3, await db.QuizAttempts.CountAsync());
        Assert.Single(await db.LessonProgress.ToListAsync());
        var lesson = await new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, Ct);
        Assert.True(lesson.IsCompleted);
        Assert.Equal(100, lesson.Quiz!.BestScorePercent);
    }

    [Fact]
    public async Task BestScore_IsTheCallersOwn()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        await Service(db, FakeCurrentUser.Learner).SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);

        var lesson = await new LessonService(db, FakeCurrentUser.Author).GetAsync(SeedIds.CppLesson1, Ct);

        Assert.Null(lesson.Quiz!.BestScorePercent);
    }

    [Fact]
    public async Task Complete_ThrowsConflict_WhenQuizIsNotPassed()
    {
        var (db, _) = await ArrangeAsync();
        await using var __ = db;

        await Assert.ThrowsAsync<ConflictException>(() =>
            new LessonService(db, FakeCurrentUser.Learner).CompleteAsync(SeedIds.CppLesson1, Ct));
        Assert.Empty(await db.LessonProgress.ToListAsync());
    }

    [Fact]
    public async Task Complete_StaysTrue_WhenQuizWasAddedAfterwards()
    {
        var (db, _) = await ArrangeAsync();
        await using var __ = db;
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);

        var result = await new LessonService(db, FakeCurrentUser.Learner).CompleteAsync(SeedIds.CppLesson1, Ct);

        Assert.True(result.Completed);
        Assert.True((await new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, Ct)).IsCompleted);
    }

    [Fact]
    public async Task Submit_ThrowsConflict_WhenTheQuizHasChanged()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        var service = Service(db, FakeCurrentUser.Learner);
        var right = AllRight(quiz);

        SubmitQuizRequest[] outdated =
        [
            new([right.Answers[0]]),
            new([.. right.Answers, new(Guid.NewGuid(), "x")]),
            new([right.Answers[0], new(Guid.NewGuid(), "x")]),
            Answers(quiz, "option edited meanwhile", "secret-answer"),
        ];

        foreach (var request in outdated)
            await Assert.ThrowsAsync<ConflictException>(() => service.SubmitAsync(SeedIds.CppLesson1, request, Ct));
        Assert.Empty(await db.QuizAttempts.ToListAsync());
    }

    [Fact]
    public async Task Submit_KeepsTheAttempt_WhenAConcurrentRequestCompletedTheLessonFirst()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString());
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await new Llm.Infrastructure.Persistence.Seed.DbSeeder(
            other, new Microsoft.AspNetCore.Identity.PasswordHasher<User>(),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<Llm.Infrastructure.Persistence.Seed.DbSeeder>.Instance).SeedAsync(Ct);
        other.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        var quiz = await AddQuizAsync(other, SeedIds.CppLesson1);
        var race = new LosesRaceOnce(other);
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        var result = await Service(db, FakeCurrentUser.Learner).SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);

        Assert.True(result.Passed);
        Assert.Equal(2, race.Saves);
        Assert.Equal(2, (await other.QuizAttempts.AsNoTracking().Include(a => a.Answers).SingleAsync()).Answers.Count);
        Assert.Single(await other.LessonProgress.AsNoTracking().ToListAsync());
    }

    [Fact]
    public async Task Submit_TheSameCodeAgain_GivesTheFirstResultBack()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        var service = Service(db, FakeCurrentUser.Learner);
        var code = Guid.NewGuid();

        var first = await service.SubmitAsync(SeedIds.CppLesson1, Answers(quiz, "right", "no") with { ClientId = code }, Ct);
        db.ChangeTracker.Clear();
        var again = await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz) with { ClientId = code }, Ct);

        Assert.Equal((false, true), (first.IsRepeat, again.IsRepeat));
        Assert.Equal((1, false, first.SubmittedAt), (again.CorrectCount, again.Passed, again.SubmittedAt));
        Assert.Equal(["right", "no"], again.Results.Select(r => r.GivenAnswer));
        Assert.Equal(1, await db.QuizAttempts.CountAsync());
        Assert.Empty(await db.LessonProgress.ToListAsync());

        // Another code, and none at all as from an older page, are attempts of their own. Lessons have no numbers.
        await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz) with { ClientId = Guid.NewGuid() }, Ct);
        await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);
        await service.SubmitAsync(SeedIds.CppLesson1, AllRight(quiz), Ct);
        Assert.Equal(4, await db.QuizAttempts.CountAsync(a => a.Number == null));
    }

    [Fact]
    public async Task Submit_TheCodeOfSomeoneElse_IsANewAttempt()
    {
        var (db, quiz) = await ArrangeAsync();
        await using var _ = db;
        var request = AllRight(quiz) with { ClientId = Guid.NewGuid() };
        await Service(db, FakeCurrentUser.Learner).SubmitAsync(SeedIds.CppLesson1, request, Ct);

        // The author may try the quiz without enrolling.
        var other = await Service(db, FakeCurrentUser.Author)
            .SubmitAsync(SeedIds.CppLesson1, Answers(quiz, "wrong", "no") with { ClientId = request.ClientId }, Ct);

        Assert.Equal((false, 0), (other.IsRepeat, other.CorrectCount));
        Assert.Equal(2, await db.QuizAttempts.CountAsync());
    }

    /// <summary>EF InMemory does not check unique indexes, so the first save fails here the way PostgreSQL would.</summary>
    private class LosesRaceOnce(AppDbContext other) : SaveChangesInterceptor
    {
        public int Saves { get; private set; }

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (++Saves > 1)
                return result;
            await TestDb.AddProgressAsync(other, SeedIds.Learner, SeedIds.CppLesson1);
            throw new DbUpdateException("Simulated unique violation.");
        }
    }
}
