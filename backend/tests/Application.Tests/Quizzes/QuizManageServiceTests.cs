// LỊCH SỬ THAY ĐỔI
// 2026-12-29: theo hàm khởi tạo mới của QuizService
// 2026-12-23: thêm ca bài học bị xóa trong lúc tạo, sửa, xóa quiz
// 2026-12-23: thêm WordText và bản chụp của nó; chuyển SeededOptionsAsync, BeforeFirstSave sang TestSupport
// 2026-12-23: thêm ca hai nơi cùng sửa hoặc xóa quiz
// 2026-12-23: tạo file

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Llm.Application.Tests.Quizzes;

public class QuizManageServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static UpsertQuizQuestionRequest Typed(string prompt, Guid? id = null) =>
        new(id, QuizQuestionType.TypedAnswer, prompt, null, null, ["yes"], null, $"word {prompt}");

    /// <summary>A quiz with questions A and B, and one attempt by the course author.</summary>
    private static async Task<ManageQuizResponse> ArrangeAsync(AppDbContext db)
    {
        var quiz = await new QuizManageService(db, FakeCurrentUser.Author)
            .SaveAsync(SeedIds.CppLesson1, new([Typed("A"), Typed("B")]), Ct);
        await new QuizService(db, new LessonService(db, FakeCurrentUser.Author), TimeProvider.System).SubmitAsync(
            SeedIds.CppLesson1, new(quiz.Questions.Select(q => new SubmitQuizAnswer(q.Id, "yes")).ToList()), Ct);
        return quiz;
    }

    [Fact]
    public async Task Save_CreatesQuiz_WithCleanedTexts()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        var saved = await service.SaveAsync(SeedIds.CppLesson1, new(
            [new(null, QuizQuestionType.SingleChoice, " Pick ", " ", [" ni\u030C ", "b"], ["ni\u030C"], " ", " ni\u030C ")]), Ct);

        Assert.Equal(80, saved.PassPercent);
        var question = Assert.Single(saved.Questions);
        Assert.Equal("Pick", question.Prompt);
        Assert.Equal(["nǐ", "b"], question.Options);
        Assert.Equal(["nǐ"], question.Answers);
        Assert.Null(question.AudioText);
        Assert.Null(question.Explanation);
        Assert.Equal("nǐ", question.WordText);
        Assert.Equal("nǐ", (await service.GetAsync(SeedIds.CppLesson1, Ct)).Questions[0].WordText);
    }

    [Fact]
    public async Task Save_UpdatesInPlace_Reorders_Adds_AndDeletes_KeepingHistory()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var (a, b) = await ArrangeAsync(db) is { Questions: [var first, var second] } ? (first, second) : throw new Exception();

        var saved = await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(
            SeedIds.CppLesson1, new([Typed("New"), Typed("B edited", b.Id)], 50, 1), Ct);

        Assert.Equal(50, saved.PassPercent);
        Assert.Equal(["New", "B edited"], saved.Questions.Select(q => q.Prompt));
        Assert.Equal(b.Id, saved.Questions[1].Id);
        Assert.DoesNotContain(saved.Questions, q => q.Id == a.Id);
        Assert.Single(await db.Quizzes.ToListAsync());

        // The answers are tracked here, so EF applies SetNull itself; PostgreSQL does it for rows not loaded.
        var history = await db.QuizAttemptAnswers.AsNoTracking().OrderBy(x => x.Prompt).ToListAsync();
        Assert.Equal(["A", "B"], history.Select(x => x.Prompt));
        Assert.Equal([null, b.Id], history.Select(x => x.QuestionId));
        Assert.Equal(["word A", "word B"], history.Select(x => x.WordText));
        Assert.All(history, x => Assert.True(x.IsCorrect));
    }

    [Fact]
    public async Task Save_ThrowsBadRequest_WhenQuestionBelongsToAnotherQuiz()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            service.SaveAsync(SeedIds.CppLesson2, new([Typed("Stolen", quiz.Questions[0].Id)]), Ct));
        Assert.Equal("A", (await service.GetAsync(SeedIds.CppLesson1, Ct)).Questions[0].Prompt);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(SeedIds.CppLesson2, Ct));
    }

    [Fact]
    public async Task OnlyOwnerAndAdmin_CanReadOrChange()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await ArrangeAsync(db);

        foreach (var user in new[] { FakeCurrentUser.Author2, FakeCurrentUser.Learner })
        {
            var service = new QuizManageService(db, user);
            await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(SeedIds.CppLesson1, Ct));
            await Assert.ThrowsAsync<ForbiddenException>(() => service.SaveAsync(SeedIds.CppLesson1, new([Typed("X")]), Ct));
            await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(SeedIds.CppLesson1, Ct));
        }

        Assert.Equal(2, (await new QuizManageService(db, FakeCurrentUser.Admin).GetAsync(SeedIds.CppLesson1, Ct)).Questions.Count);
    }

    [Fact]
    public async Task Delete_KeepsCompletedLessons()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await ArrangeAsync(db);
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        await service.DeleteAsync(SeedIds.CppLesson1, Ct);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(SeedIds.CppLesson1, Ct));
        Assert.Single(await db.LessonProgress.ToListAsync());
        var lesson = await new LessonService(db, FakeCurrentUser.Author).GetAsync(SeedIds.CppLesson1, Ct);
        Assert.True(lesson.IsCompleted);
        Assert.Null(lesson.Quiz);
    }

    [Fact]
    public async Task Save_ThrowsConflict_WhenVersionIsOld_AndLosesNoQuestion()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var loaded = await ArrangeAsync(db);
        var (a, b) = (loaded.Questions[0].Id, loaded.Questions[1].Id);
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        // Only questions change, and the version still goes up.
        var first = await service.SaveAsync(
            SeedIds.CppLesson1, new([Typed("A", a), Typed("B", b), Typed("C")], loaded.PassPercent, loaded.Version), Ct);
        Assert.Equal(loaded.Version + 1, first.Version);

        await Assert.ThrowsAsync<ConflictException>(() => service.SaveAsync(
            SeedIds.CppLesson1, new([Typed("A", a), Typed("B", b)], loaded.PassPercent, loaded.Version), Ct));
        Assert.Equal(["A", "B", "C"], (await service.GetAsync(SeedIds.CppLesson1, Ct)).Questions.Select(q => q.Prompt));

        var second = await service.SaveAsync(SeedIds.CppLesson1, new([Typed("A", a)], loaded.PassPercent, first.Version), Ct);
        Assert.Equal("A", Assert.Single(second.Questions).Prompt);
        Assert.Equal(second.Version, (await service.GetAsync(SeedIds.CppLesson1, Ct)).Version);
    }

    [Fact]
    public async Task Save_ThrowsConflict_BeforeCheckingIds_WhenQuizWasCreatedOrDeletedMeanwhile()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        var service = new QuizManageService(db, FakeCurrentUser.Author);
        var edited = Typed("A", quiz.Questions[0].Id);

        await Assert.ThrowsAsync<ConflictException>(() => service.SaveAsync(SeedIds.CppLesson1, new([Typed("X")]), Ct));
        await Assert.ThrowsAsync<ConflictException>(() =>
            service.SaveAsync(SeedIds.CppLesson1, new([Typed("X", Guid.NewGuid())], 80, quiz.Version + 1), Ct));
        await service.DeleteAsync(SeedIds.CppLesson1, Ct);
        await Assert.ThrowsAsync<ConflictException>(() =>
            service.SaveAsync(SeedIds.CppLesson1, new([edited], 80, quiz.Version), Ct));

        Assert.Empty(await db.Quizzes.ToListAsync());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task SaveAndDelete_ThrowConflict_WhenQuizChangesJustBeforeSaving(bool delete)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var quiz = await ArrangeAsync(other);
        var otherEditor = new QuizManageService(other, FakeCurrentUser.Admin);
        var race = new BeforeFirstSave(() => otherEditor.SaveAsync(
            SeedIds.CppLesson1, new([Typed("B", quiz.Questions[1].Id)], 80, quiz.Version), Ct));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        await Assert.ThrowsAsync<ConflictException>(() => delete
            ? service.DeleteAsync(SeedIds.CppLesson1, Ct)
            : service.SaveAsync(SeedIds.CppLesson1, new([Typed("A", quiz.Questions[0].Id)], 80, quiz.Version), Ct));

        var kept = await otherEditor.GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal("B", Assert.Single(kept.Questions).Prompt);
    }

    [Theory]
    [InlineData("create", true)]
    [InlineData("edit", false)] // the version is no longer there
    [InlineData("edit", true)] // a new question has no quiz to go to
    [InlineData("delete", false)]
    public async Task SaveAndDelete_ThrowNotFound_WhenTheLessonIsDeletedJustBeforeSaving(string action, bool failForeignKey)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var quiz = action == "create" ? null : await new QuizManageService(other, FakeCurrentUser.Admin)
            .SaveAsync(SeedIds.CppLesson1, new([Typed("A")]), Ct);
        var race = new BeforeFirstSave(() => BeforeFirstSave.DeleteLessonAsync(other, SeedIds.CppLesson1, failForeignKey));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);
        var service = new QuizManageService(db, FakeCurrentUser.Author);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => action == "delete"
            ? service.DeleteAsync(SeedIds.CppLesson1, Ct)
            : service.SaveAsync(SeedIds.CppLesson1, new([Typed("B", quiz?.Questions[0].Id)], 80, quiz?.Version), Ct));
        Assert.Equal(ErrorMessages.LessonNotFound, error.Message);
    }

    [Fact]
    public async Task Save_TriesAgain_AfterADeadlock()
    {
        var options = await TestDb.SeededOptionsAsync();
        // The way EF and Npgsql report a deadlock.
        var deadlock = new BeforeFirstSave(() => throw new InvalidOperationException("transient", new DbUpdateException(
            "save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.DeadlockDetected))));
        await using var db = new AppDbContext(options.AddInterceptors(deadlock).Options, TimeProvider.System);

        var saved = await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(SeedIds.CppLesson1, new([Typed("A")]), Ct);

        Assert.Equal(1, saved.Version);
        Assert.Single(await db.QuizQuestions.AsNoTracking().ToListAsync());
    }
}
