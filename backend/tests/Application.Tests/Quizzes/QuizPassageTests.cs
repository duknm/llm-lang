// LỊCH SỬ THAY ĐỔI
// 2026-12-29: theo hàm khởi tạo mới của QuizService
// 2026-12-28: tạo file

using System.Text.Json;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Llm.Application.Tests.Quizzes;

/// <summary>Passages shared by questions, and the time limit.</summary>
public class QuizPassageTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static QuizManageService Service(AppDbContext db) => new(db, FakeCurrentUser.Author);

    private static UpsertQuizQuestionRequest Question(string prompt, int? passage = null, Guid? id = null) =>
        new(id, QuizQuestionType.TypedAnswer, prompt, null, null, ["SECRET"], "SECRET", "SECRET", passage);

    private static UpsertQuizPassageRequest Passage(string content, Guid? id = null) => new(id, null, content, null);

    /// <summary>A question on its own, two about passage "P", one about passage "Q". 60 minutes.</summary>
    private static Task<ManageQuizResponse> ArrangeAsync(AppDbContext db) => Service(db).SaveAsync(
        SeedIds.CppLesson1,
        new([Question("1"), Question("2", 0), Question("3", 0), Question("4", 1)], 80, null, [Passage("P"), Passage("Q")], 60), Ct);

    /// <summary>What an editor sends back without changing anything.</summary>
    private static UpsertQuizRequest Same(ManageQuizResponse quiz)
    {
        var ids = quiz.Passages.Select(p => (Guid?)p.Id).ToList();
        return new(
            quiz.Questions.Select(q => Question(q.Prompt, q.PassageId is null ? null : ids.IndexOf(q.PassageId), q.Id)).ToList(),
            quiz.PassPercent, quiz.Version,
            quiz.Passages.Select(p => new UpsertQuizPassageRequest(p.Id, p.Title, p.Content, p.Source)).ToList(),
            quiz.TimeLimitMinutes);
    }

    /// <summary>"prompt:content" per question, read again from the database.</summary>
    private static async Task<string[]> StoredAsync(AppDbContext db)
    {
        db.ChangeTracker.Clear();
        var quiz = await Service(db).GetAsync(SeedIds.CppLesson1, Ct);
        return quiz.Questions.Select(q => $"{q.Prompt}:{quiz.Passages.SingleOrDefault(p => p.Id == q.PassageId)?.Content}").ToArray();
    }

    [Fact]
    public async Task Save_CreatesPassagesAndTimeLimit_WithCleanedTexts()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var saved = await Service(db).SaveAsync(SeedIds.CppLesson1, new(
            [Question("1", 1), Question("2", 0)], 80, null,
            [new(null, " Title ", " Line 1\nni\u030C ", " Source "), new(null, " ", "Second", "")], 60), Ct);

        Assert.Equal(60, saved.TimeLimitMinutes);
        // In the order of their questions, not the order sent.
        Assert.Equal([(null, "Second", null), ("Title", "Line 1\nnǐ", "Source")], saved.Passages.Select(p => (p.Title, p.Content, p.Source)));
        Assert.Equal(saved.Passages.Select(p => (Guid?)p.Id), saved.Questions.Select(q => q.PassageId));
        Assert.Equal(["1:Second", "2:Line 1\nnǐ"], await StoredAsync(db));
        Assert.Equal(60, (await Service(db).GetAsync(SeedIds.CppLesson1, Ct)).TimeLimitMinutes);
    }

    [Fact]
    public async Task Save_EditsInPlace_AndRaisesTheVersion_WhenOnlyAPassageChanges()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        db.ChangeTracker.Clear();

        var request = Same(quiz);
        var saved = await Service(db).SaveAsync(
            SeedIds.CppLesson1, request with { Passages = [request.Passages![0] with { Content = "P edited" }, request.Passages[1]] }, Ct);

        Assert.Equal(quiz.Version + 1, saved.Version);
        Assert.Equal(quiz.Passages.Select(p => p.Id), saved.Passages.Select(p => p.Id));
        Assert.Equal(["1:", "2:P edited", "3:P edited", "4:Q"], await StoredAsync(db));
        await Assert.ThrowsAsync<ConflictException>(() => Service(db).SaveAsync(SeedIds.CppLesson1, request, Ct));
    }

    [Fact]
    public async Task Save_ReordersPassages_WithTheirQuestions()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        db.ChangeTracker.Clear();
        var same = Same(quiz);

        var saved = await Service(db).SaveAsync(SeedIds.CppLesson1, same with
        {
            Questions = [same.Questions[3], same.Questions[2], same.Questions[1], same.Questions[0]],
        }, Ct);

        Assert.Equal([quiz.Passages[1].Id, quiz.Passages[0].Id], saved.Passages.Select(p => p.Id));
        Assert.Equal(["4:Q", "3:P", "2:P", "1:"], await StoredAsync(db));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Save_DeletesAPassage_KeepingItsQuestions(bool moveToOther)
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        db.ChangeTracker.Clear();
        var same = Same(quiz);

        // Passage "P" goes; its questions stay on their own, or move to "Q".
        var saved = await Service(db).SaveAsync(SeedIds.CppLesson1, same with
        {
            Passages = [same.Passages![1]],
            Questions = same.Questions.Select((q, i) => q with { PassageIndex = i == 3 || (moveToOther && i > 0) ? 0 : null }).ToList(),
        }, Ct);

        Assert.Equal(quiz.Questions.Select(q => q.Id), saved.Questions.Select(q => q.Id));
        Assert.Equal(quiz.Passages[1].Id, Assert.Single(saved.Passages).Id);
        Assert.Equal(moveToOther ? ["1:", "2:Q", "3:Q", "4:Q"] : ["1:", "2:", "3:", "4:Q"], await StoredAsync(db));
        Assert.Single(await db.QuizPassages.ToListAsync());
    }

    [Fact]
    public async Task Save_RemovesTheTimeLimitAndAllPassages_WhenSentEmpty()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        db.ChangeTracker.Clear();

        var saved = await Service(db).SaveAsync(SeedIds.CppLesson1, new([Question("only")], 80, quiz.Version, [], null), Ct);

        Assert.Null(saved.TimeLimitMinutes);
        Assert.Empty(await db.QuizPassages.ToListAsync());
    }

    [Fact]
    public async Task Save_ThrowsBadRequest_ForAPassageOfAnotherQuiz_OrAnUnknownOne()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);

        foreach (var id in new[] { quiz.Passages[0].Id, Guid.NewGuid() })
        {
            var error = await Assert.ThrowsAsync<BadRequestException>(() => Service(db).SaveAsync(
                SeedIds.CppLesson2, new([Question("1", 0)], 80, null, [Passage("Stolen", id)]), Ct));
            Assert.Equal(ErrorMessages.QuizPassageUnknown, error.Message);
        }
        Assert.Equal(["1:", "2:P", "3:P", "4:Q"], await StoredAsync(db));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public async Task OldEditorPage_CannotWipePassagesOrTheTimeLimit(bool hasPassage, bool hasLimit)
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await Service(db).SaveAsync(SeedIds.CppLesson1, new(
            [Question("1", hasPassage ? 0 : null)], 80, null, hasPassage ? [Passage("P")] : [], hasLimit ? 60 : null), Ct);
        db.ChangeTracker.Clear();

        var error = await Assert.ThrowsAsync<ConflictException>(() => Service(db).SaveAsync(
            SeedIds.CppLesson1, new([Question("changed", null, quiz.Questions[0].Id)], 80, quiz.Version), Ct));

        Assert.Equal(ErrorMessages.QuizEditorOutdated, error.Message);
        Assert.Equal([hasPassage ? "1:P" : "1:"], await StoredAsync(db));
        Assert.Equal(hasLimit ? 60 : null, (await Service(db).GetAsync(SeedIds.CppLesson1, Ct)).TimeLimitMinutes);
    }

    [Fact]
    public async Task OldEditorPage_StillSavesAQuizWithoutThem()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var created = await Service(db).SaveAsync(SeedIds.CppLesson1, new([Question("1")]), Ct);

        var saved = await Service(db).SaveAsync(
            SeedIds.CppLesson1, new([Question("changed", null, created.Questions[0].Id)], 80, created.Version), Ct);

        Assert.Equal("changed", Assert.Single(saved.Questions).Prompt);
    }

    [Fact]
    public async Task PassageLeftWithoutQuestions_IsNotShown_AndGoesWithTheNextSave()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await ArrangeAsync(db);
        // An API without passages deletes questions and knows nothing of what they belonged to.
        db.QuizQuestions.Remove(await db.QuizQuestions.SingleAsync(q => q.Prompt == "4"));
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var loaded = await Service(db).GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal(quiz.Passages[0].Id, Assert.Single(loaded.Passages).Id);
        await Service(db).SaveAsync(SeedIds.CppLesson1, Same(loaded), Ct);

        Assert.Single(await db.QuizPassages.ToListAsync());
    }

    [Fact]
    public async Task Save_ThrowsConflict_WhenThePassageOfAMovedQuestionWasJustDeleted()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var quiz = await ArrangeAsync(other);
        other.ChangeTracker.Clear();
        var same = Same(quiz);
        var race = new BeforeFirstSave(async () =>
        {
            await Service(other).SaveAsync(SeedIds.CppLesson1, same with
            {
                Questions = same.Questions.Select(q => q with { PassageIndex = null }).ToList(), Passages = [],
            }, Ct);
            // What PostgreSQL answers when a question is given a passage that is gone.
            throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));
        });
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        var error = await Assert.ThrowsAsync<ConflictException>(() => Service(db).SaveAsync(
            SeedIds.CppLesson1, same with { Questions = [same.Questions[0] with { PassageIndex = 0 }, .. same.Questions.Skip(1)] }, Ct));

        Assert.Equal(ErrorMessages.QuizEditConflict, error.Message);
    }

    [Fact]
    public async Task Learner_GetsPassagesAndTheLimit_ButNoAnswers()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var saved = await ArrangeAsync(db);
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var lessons = new LessonService(db, FakeCurrentUser.Learner);

        var quiz = await new QuizService(db, lessons, TimeProvider.System).GetAsync(SeedIds.CppLesson1, Ct);

        Assert.Equal(60, quiz.TimeLimitMinutes);
        Assert.Equal(60, (await lessons.GetAsync(SeedIds.CppLesson1, Ct)).Quiz!.TimeLimitMinutes);
        Assert.Equal(saved.Passages, quiz.Passages);
        Assert.Equal(saved.Questions.Select(q => (q.Id, q.PassageId)), quiz.Questions.Select(q => (q.Id, q.PassageId)));
        var json = JsonSerializer.Serialize(quiz, JsonSerializerOptions.Web);
        foreach (var hidden in new[] { "SECRET", "answers", "explanation", "wordText" })
            Assert.DoesNotContain(hidden, json, StringComparison.OrdinalIgnoreCase);
    }
}
