// LỊCH SỬ THAY ĐỔI
// 2026-12-24: từ không có phiên âm: đổi nghĩa qua CSV là từ mới
// 2026-12-24: thêm test giữ Id của từ và thẻ ôn khi lưu, ghép từ không có Id
// 2026-12-23: thêm ca bài học bị xóa trong lúc lưu từ
// 2026-12-23: tạo file

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using System.Text.Json;

namespace Llm.Application.Tests.Lessons;

/// <summary>Uses the C++ course of the seed data: published, with sequential lock.</summary>
public class LessonWordManageServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static UpsertLessonWordsRequest Words(int version, params string[] texts) =>
        new(version, texts.Select(t => new UpsertLessonWordRequest(t, null, null, $"nghĩa {t}", null)).ToList());

    private static CourseManageService Courses(AppDbContext db) =>
        new(db, FakeCurrentUser.Author, new CourseService(db, FakeCurrentUser.Author));

    [Fact]
    public async Task Save_StoresCleanedTexts_AndLeavesTheSharedVocabularyAlone()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        Assert.Equal(0, (await service.GetAsync(SeedIds.CppLesson1, Ct)).Version);

        await service.SaveAsync(SeedIds.CppLesson1, new(0,
        [
            new(" 学 ", "學", "xue\u0301", " học ", "学习"),
            new("人", " 人", " ", "người", ""),
        ]), Ct);

        var saved = await service.GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal(1, saved.Version);
        Assert.Equal(
            [new("学", "學", "xué", "học", "学习"), new("人", null, null, "người", null)],
            saved.Words.Select(w => new LessonWordResponse(w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example)));
        Assert.Empty(await db.Words.ToListAsync());
    }

    [Fact]
    public async Task Save_ReplacesTheList_AndCanEmptyIt()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        await service.SaveAsync(SeedIds.CppLesson1, Words(0, "a", "b"), Ct);
        await service.SaveAsync(SeedIds.CppLesson2, Words(0, "z"), Ct);

        var second = await service.SaveAsync(SeedIds.CppLesson1, Words(1, "c", "a"), Ct);
        Assert.Equal(["c", "a"], (await service.GetAsync(SeedIds.CppLesson1, Ct)).Words.Select(w => w.Text));

        Assert.Equal(3, (await service.SaveAsync(SeedIds.CppLesson1, Words(second.Version), Ct)).Version);
        Assert.Equal("z", (await db.LessonWords.AsNoTracking().SingleAsync()).Text);
    }

    public record MatchRow(int? Id, string Text, string? Reading, string Meaning);
    public record MatchCase(string Name, string?[][] Saved, MatchRow[] Rows, int?[] Expected);

    private static readonly MatchCase[] MatchCases = JsonSerializer.Deserialize<MatchCase[]>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Lessons", "word-match-cases.json")), JsonSerializerOptions.Web)!;

    public static TheoryData<string> MatchCaseNames => new(MatchCases.Select(c => c.Name));

    /// <summary>The editor runs the same cases (words.test.tsx).</summary>
    [Theory]
    [MemberData(nameof(MatchCaseNames))]
    public async Task Save_MatchesRowsWithSavedWords(string name)
    {
        var test = MatchCases.Single(c => c.Name == name);
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        var saved = (await service.SaveAsync(SeedIds.CppLesson1, new(0,
            test.Saved.Select(w => new UpsertLessonWordRequest(w[0]!, null, w[1], w[2]!, null)).ToList()), Ct)).Words;
        db.ChangeTracker.Clear();

        var words = (await service.SaveAsync(SeedIds.CppLesson1, new(1,
            test.Rows.Select(r => new UpsertLessonWordRequest(
                r.Text, null, r.Reading, r.Meaning, null, r.Id is { } i ? saved[i].Id : null)).ToList()), Ct)).Words;

        var savedIds = saved.Select(w => w.Id).ToList();
        Assert.Equal(test.Expected, words.Select(w => savedIds.IndexOf(w.Id) is var i and >= 0 ? i : (int?)null));
        // What is stored is what was answered: updated, added and deleted.
        Assert.Equal(words, (await service.GetAsync(SeedIds.CppLesson1, Ct)).Words);
        Assert.Equal(test.Rows.Length, await db.LessonWords.CountAsync());
    }

    [Fact]
    public async Task Save_KeepsTheCardsOfWordsThatStay_AndDeletesOnlyThoseOfRemovedWords()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        var saved = (await service.SaveAsync(SeedIds.CppLesson1, Words(0, "a", "b", "c"), Ct)).Words;
        var cards = saved.Select(w => new ReviewCard { UserId = SeedIds.Learner, LessonWordId = w.Id }).ToList();
        // They stay tracked: the in-memory database only cascades to rows EF has loaded.
        db.ReviewCards.AddRange(cards);
        await db.SaveChangesAsync();

        await service.SaveAsync(SeedIds.CppLesson1, new(1,
        [
            new("c, sửa chữ", null, null, "nghĩa c", null, saved[2].Id),
            new("a", null, "ây", "nghĩa a", null),
            new("d", null, null, "nghĩa d", null),
        ]), Ct);

        var left = await db.ReviewCards.AsNoTracking().OrderBy(c => c.LessonWord!.OrderIndex)
            .Select(c => new { c.Id, c.LessonWord!.Text }).ToListAsync();
        Assert.Equal([(cards[2].Id, "c, sửa chữ"), (cards[0].Id, "a")], left.Select(c => (c.Id, c.Text)));
    }

    [Fact]
    public async Task Save_RejectsTheIdOfAnotherLesson_AndChangesNothing()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        var other = (await service.SaveAsync(SeedIds.CppLesson2, Words(0, "other"), Ct)).Words[0];
        await service.SaveAsync(SeedIds.CppLesson1, Words(0, "a"), Ct);

        foreach (var id in new[] { other.Id, Guid.NewGuid(), Guid.Empty })
        {
            await Assert.ThrowsAsync<BadRequestException>(() => service.SaveAsync(
                SeedIds.CppLesson1, new(1, [new("stolen", null, null, "x", null, id)]), Ct));
        }

        await db.SaveChangesAsync();
        Assert.Equal(["a", "other"], await db.LessonWords.AsNoTracking().OrderBy(w => w.Text).Select(w => w.Text).ToListAsync());
        Assert.Equal(1, (await service.GetAsync(SeedIds.CppLesson1, Ct)).Version);
    }

    [Fact]
    public async Task OnlyOwnerAndAdmin_CanReadOrChange()
    {
        await using var db = await TestDb.CreateSeededAsync();
        foreach (var user in new[] { FakeCurrentUser.Author2, FakeCurrentUser.Learner })
        {
            var service = new LessonWordManageService(db, user);
            await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(SeedIds.CppLesson1, Ct));
            await Assert.ThrowsAsync<ForbiddenException>(() => service.SaveAsync(SeedIds.CppLesson1, Words(0, "x"), Ct));
        }
        Assert.Empty(await db.LessonWords.ToListAsync());

        var admin = new LessonWordManageService(db, FakeCurrentUser.Admin);
        Assert.Single((await admin.SaveAsync(SeedIds.CppLesson1, Words(0, "x"), Ct)).Words);
        await Assert.ThrowsAsync<NotFoundException>(() => admin.GetAsync(Guid.NewGuid(), Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => admin.SaveAsync(Guid.NewGuid(), Words(0), Ct));
    }

    [Fact]
    public async Task Save_ThrowsConflict_WhenVersionIsOld()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var service = new LessonWordManageService(db, FakeCurrentUser.Author);
        await service.SaveAsync(SeedIds.CppLesson1, Words(0, "a"), Ct);

        await Assert.ThrowsAsync<ConflictException>(() => service.SaveAsync(SeedIds.CppLesson1, Words(0, "b"), Ct));
        await Assert.ThrowsAsync<ConflictException>(() => service.SaveAsync(SeedIds.CppLesson1, Words(2, "b"), Ct));

        Assert.Equal("a", Assert.Single((await service.GetAsync(SeedIds.CppLesson1, Ct)).Words).Text);
    }

    [Fact]
    public async Task Save_ThrowsConflict_WhenTheListChangesJustBeforeSaving()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var otherEditor = new LessonWordManageService(other, FakeCurrentUser.Admin);
        await otherEditor.SaveAsync(SeedIds.CppLesson1, Words(0), Ct);
        var race = new BeforeFirstSave(() => otherEditor.SaveAsync(SeedIds.CppLesson1, Words(1, "theirs"), Ct));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        // Emptying the list, because the in-memory database would keep rows inserted by a save that fails.
        await Assert.ThrowsAsync<ConflictException>(() =>
            new LessonWordManageService(db, FakeCurrentUser.Author).SaveAsync(SeedIds.CppLesson1, Words(1), Ct));

        Assert.Equal("theirs", Assert.Single((await otherEditor.GetAsync(SeedIds.CppLesson1, Ct)).Words).Text);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Save_ThrowsNotFound_WhenTheLessonIsDeletedJustBeforeSaving(bool hasList)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        if (hasList)
            await new LessonWordManageService(other, FakeCurrentUser.Admin).SaveAsync(SeedIds.CppLesson1, Words(0, "a"), Ct);
        var race = new BeforeFirstSave(() => BeforeFirstSave.DeleteLessonAsync(other, SeedIds.CppLesson1, failForeignKey: !hasList));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        await Assert.ThrowsAsync<NotFoundException>(() => new LessonWordManageService(db, FakeCurrentUser.Author)
            .SaveAsync(SeedIds.CppLesson1, hasList ? Words(1) : Words(0, "b"), Ct));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task SavingOrDeletingTheLesson_Works_WhenItsWordsChangeMeanwhile(bool delete)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var words = new LessonWordManageService(other, FakeCurrentUser.Admin);
        await words.SaveAsync(SeedIds.CppLesson1, Words(0, "a"), Ct);
        var chapterId = await other.Lessons.Where(l => l.Id == SeedIds.CppLesson1).Select(l => l.ChapterId).SingleAsync();
        var race = new BeforeFirstSave(() => words.SaveAsync(SeedIds.CppLesson1, Words(1, "b"), Ct));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        if (delete)
            await Courses(db).DeleteLessonAsync(SeedIds.CppLesson1, Ct);
        else
            await Courses(db).SaveLessonAsync(SeedIds.CppLesson1, new(chapterId, "Renamed", "", null, 1), Ct);

        var title = await other.Lessons.AsNoTracking().Where(l => l.Id == SeedIds.CppLesson1).Select(l => l.Title).SingleOrDefaultAsync();
        Assert.Equal(delete ? null : "Renamed", title);
    }

    [Fact]
    public async Task DeleteLesson_TriesAgain_AfterADeadlock()
    {
        var options = await TestDb.SeededOptionsAsync();
        var deadlock = new BeforeFirstSave(() => throw new InvalidOperationException("transient", new DbUpdateException(
            "save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.DeadlockDetected))));
        await using var db = new AppDbContext(options.AddInterceptors(deadlock).Options, TimeProvider.System);

        await Courses(db).DeleteLessonAsync(SeedIds.CppLesson1, Ct);

        Assert.False(await db.Lessons.AnyAsync(l => l.Id == SeedIds.CppLesson1));
    }

    [Fact]
    public async Task Learner_SeesWordsAndLanguage_OnlyWhenTheLessonIsOpenToThem()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var editor = new LessonWordManageService(db, FakeCurrentUser.Author);
        await editor.SaveAsync(SeedIds.CppLesson1, Words(0, "b", "a"), Ct);
        await editor.SaveAsync(SeedIds.CppLesson2, Words(0, "c"), Ct);
        var lessons = new LessonService(db, FakeCurrentUser.Learner);
        await Assert.ThrowsAsync<ForbiddenException>(() => lessons.GetAsync(SeedIds.CppLesson1, Ct));

        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        var lesson = await lessons.GetAsync(SeedIds.CppLesson1, Ct);
        Assert.Equal(["b", "a"], lesson.Words.Select(w => w.Text));
        Assert.Null(lesson.Language);
        // Still locked: the first lesson is not done.
        await Assert.ThrowsAsync<ForbiddenException>(() => lessons.GetAsync(SeedIds.CppLesson2, Ct));

        var language = await TestDb.AddLanguageAsync(db);
        var course = await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
        course.LanguageId = language.Id;
        await db.SaveChangesAsync();
        Assert.Equal("zh-CN", (await lessons.GetAsync(SeedIds.CppLesson1, Ct)).Language!.TtsLocale);

        course.Status = CourseStatus.Draft;
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<NotFoundException>(() => lessons.GetAsync(SeedIds.CppLesson1, Ct));
    }
}
