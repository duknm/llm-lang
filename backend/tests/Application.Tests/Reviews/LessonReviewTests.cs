// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca khóa mất ngôn ngữ đúng lúc ghi lượt ôn
// 2026-12-30: thẻ của khóa không ngôn ngữ bị ẩn, thẻ của bộ từ còn nguyên
// 2026-12-26: thẻ có mã và font của dạng chữ thứ hai
// 2026-12-24: thêm test bài bị xóa giữa chừng; đổi tên test bấm đúp
// 2026-12-24: tạo file

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Reviews;
using Llm.Application.Reviews.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Llm.Application.Tests.Reviews;

/// <summary>Review cards of lesson words. Uses the C++ course of the seed data: published, with sequential lock.</summary>
public class LessonReviewTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly DateTimeOffset DayStart = DateTimeOffset.UtcNow.AddHours(-1);
    private static readonly DateTimeOffset DayEnd = DayStart.AddDays(1);

    private static ReviewService Reviews(AppDbContext db, FakeCurrentUser user) =>
        new(db, user, TimeProvider.System, new LessonService(db, user));

    private static Task<LessonReviewResponse> StartAsync(AppDbContext db, FakeCurrentUser user, Guid? lessonId = null) =>
        Reviews(db, user).StartLessonAsync(lessonId ?? SeedIds.CppLesson1, new NewCardsRequest(DayStart), Ct);

    private static Task<DueCardsResponse> DueAsync(AppDbContext db, FakeCurrentUser user, Guid? wordListId = null, Guid? courseId = null) =>
        Reviews(db, user).GetDueAsync(new DueCardsQuery(DayEnd, wordListId, courseId), Ct);

    private static Task<IReadOnlyList<ReviewCourseItem>> CoursesAsync(AppDbContext db, FakeCurrentUser user) =>
        Reviews(db, user).GetCoursesAsync(new WordListQuery(DayEnd), Ct);

    private static SubmitReviewRequest Good() => new(
        ReviewRating.Good, DateTimeOffset.UtcNow, ReviewState.Learning, DateTimeOffset.UtcNow.AddMinutes(10), 2.3, 2.1, 0, 1, 1, 0);

    private static async Task<IReadOnlyList<ManageLessonWordResponse>> SaveWordsAsync(AppDbContext db, Guid lessonId, int count, string prefix) =>
        (await new LessonWordManageService(db, FakeCurrentUser.Admin).SaveAsync(lessonId, new(0,
            Enumerable.Range(1, count).Select(i => new UpsertLessonWordRequest($"{prefix}{i:00}", null, $"r{i}", $"nghĩa {i}", $"ví dụ {i}")).ToList()), Ct)).Words;

    /// <summary>12 words in the first lesson and 2 in the second; the course has a language and the learner is enrolled.</summary>
    private static async Task SetUpAsync(AppDbContext db)
    {
        var language = await TestDb.AddLanguageAsync(db);
        (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).LanguageId = language.Id;
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        await SaveWordsAsync(db, SeedIds.CppLesson1, 12, "a");
        await SaveWordsAsync(db, SeedIds.CppLesson2, 2, "b");
        db.ChangeTracker.Clear();
    }

    private static async Task<AppDbContext> CreateDbAsync()
    {
        var db = await TestDb.CreateSeededAsync();
        await SetUpAsync(db);
        return db;
    }

    [Fact]
    public async Task Start_AddsWordsInLessonOrder_AndNoMoreThanTheDailyLimit()
    {
        await using var db = await CreateDbAsync();
        var service = Reviews(db, FakeCurrentUser.Learner);
        Assert.Equal(new(0, 0, 12, 0, 10), await service.GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct));

        Assert.Equal(new(10, 10, 12, 10, 10), await StartAsync(db, FakeCurrentUser.Learner));
        Assert.Equal(new(0, 10, 12, 10, 10), await StartAsync(db, FakeCurrentUser.Learner));

        Assert.Equal(new(0, 10, 12, 10, 10), await service.GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct));
        var due = await DueAsync(db, FakeCurrentUser.Learner);
        Assert.Equal(Enumerable.Range(1, 10).Select(i => $"a{i:00}"), due.Cards.Select(c => c.Word.Text));
    }

    [Fact]
    public async Task Start_SharesTheDailyLimitWithWordLists_InBothDirections()
    {
        await using var db = await CreateDbAsync();
        var language = await db.Languages.SingleAsync();
        var list = new WordList { Code = "test", Name = "Bộ thử", Language = language };
        for (var i = 1; i <= 7; i++)
            list.Entries.Add(new WordListEntry { OrderIndex = i, Word = new Word { Language = language, Text = $"w{i}" } });
        db.WordLists.Add(list);
        await db.SaveChangesAsync();
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);
        var service = Reviews(db, FakeCurrentUser.Learner);

        Assert.Equal(2, (await StartAsync(db, FakeCurrentUser.Learner, SeedIds.CppLesson2)).AddedCount);
        Assert.Equal(new(7, 9, 10, 0), await service.StartWordListAsync(list.Id, new(DayStart), Ct));
        Assert.Equal(new(1, 1, 12, 10, 10), await StartAsync(db, FakeCurrentUser.Learner));

        // Each filter gives only its own cards.
        Assert.Equal(10, (await DueAsync(db, FakeCurrentUser.Learner)).Total);
        var ofList = await DueAsync(db, FakeCurrentUser.Learner, wordListId: list.Id);
        Assert.Equal(7, ofList.Total);
        Assert.All(ofList.Cards, c => Assert.Equal((null, null, null, "zh-CN"), (c.CourseId, c.CourseTitle, c.Word.Example, c.Word.TtsLocale)));
        Assert.All(ofList.Cards, c => Assert.Equal(("zh-Hant", "Noto TC"), (c.Word.TextAltLang, c.Word.TextAltFontFamily)));
        var ofCourse = await DueAsync(db, FakeCurrentUser.Learner, courseId: SeedIds.CppCourse);
        Assert.Equal(["b01", "b02", "a01"], ofCourse.Cards.Select(c => c.Word.Text));
        Assert.Equal(0, (await DueAsync(db, FakeCurrentUser.Learner, courseId: Guid.NewGuid())).Total);
    }

    [Fact]
    public async Task Start_LooksAgain_WhenADoubleClickAddedTheSameWordsFirst()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await SetUpAsync(other);
        // The in-memory database has no unique index, so the error of PostgreSQL is thrown here.
        var doubleClick = new BeforeFirstSave(async () =>
        {
            await StartAsync(other, FakeCurrentUser.Learner);
            throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.UniqueViolation));
        });
        await using (var db = new AppDbContext(options.AddInterceptors(doubleClick).Options, TimeProvider.System))
            Assert.Equal(new(0, 10, 12, 10, 10), await StartAsync(db, FakeCurrentUser.Learner));
        Assert.Equal(10, await other.ReviewCards.CountAsync());
    }

    [Fact]
    public async Task Start_SkipsAWordDeletedMeanwhile()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await SetUpAsync(other);
        var deleted = new BeforeFirstSave(async () =>
        {
            other.LessonWords.Remove(await other.LessonWords.SingleAsync(w => w.Text == "a01"));
            await other.SaveChangesAsync();
            throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));
        });
        await using var db = new AppDbContext(options.AddInterceptors(deleted).Options, TimeProvider.System);

        Assert.Equal(new(10, 10, 11, 10, 10), await StartAsync(db, FakeCurrentUser.Learner));
        Assert.False(await other.ReviewCards.AnyAsync(c => c.LessonWord == null));
    }

    [Fact]
    public async Task Start_IsNotFound_WhenTheLessonIsDeletedMeanwhile()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await SetUpAsync(other);
        var deleted = new BeforeFirstSave(() => BeforeFirstSave.DeleteLessonAsync(other, SeedIds.CppLesson1, failForeignKey: true));
        await using var db = new AppDbContext(options.AddInterceptors(deleted).Options, TimeProvider.System);

        await Assert.ThrowsAsync<NotFoundException>(() => StartAsync(db, FakeCurrentUser.Learner));
        Assert.Empty(await other.ReviewCards.ToListAsync());
    }

    [Fact]
    public async Task Get_IsNotFound_WhenTheLessonIsDeletedAfterTheAccessCheck()
    {
        await using var db = await CreateDbAsync();
        // The day is read right after the access check.
        var service = new ReviewService(
            db, FakeCurrentUser.Learner, new ClockThatRuns(() => db.Lessons.Remove(db.Lessons.Single(l => l.Id == SeedIds.CppLesson1)), db),
            new LessonService(db, FakeCurrentUser.Learner));

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct));
    }

    private sealed class ClockThatRuns(Action action, AppDbContext db) : TimeProvider
    {
        private bool _done;

        public override DateTimeOffset GetUtcNow()
        {
            if (!_done)
            {
                _done = true;
                action();
                db.SaveChanges();
            }
            return base.GetUtcNow();
        }
    }

    [Fact]
    public async Task Start_NeedsAccessToTheLesson()
    {
        await using var db = await CreateDbAsync();
        // Not enrolled, still locked, unknown, not logged in.
        await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(db, FakeCurrentUser.Author2));
        await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(db, FakeCurrentUser.Learner, SeedIds.CppLesson2));
        await Assert.ThrowsAsync<NotFoundException>(() => StartAsync(db, FakeCurrentUser.Learner, Guid.NewGuid()));
        await Assert.ThrowsAsync<UnauthorizedException>(() => StartAsync(db, FakeCurrentUser.Guest));
        await Assert.ThrowsAsync<ForbiddenException>(
            () => Reviews(db, FakeCurrentUser.Author2).GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct));

        (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).Status = CourseStatus.Draft;
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<NotFoundException>(() => StartAsync(db, FakeCurrentUser.Learner));
        Assert.Empty(await db.ReviewCards.ToListAsync());

        // The owner can try a draft.
        Assert.Equal(10, (await StartAsync(db, FakeCurrentUser.Author)).AddedCount);
        Assert.Equal(10, (await DueAsync(db, FakeCurrentUser.Author)).Total);
    }

    [Fact]
    public async Task Start_SaysWhy_WhenTheCourseHasNoLanguage()
    {
        await using var db = await CreateDbAsync();
        (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).LanguageId = null;
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<ConflictException>(() => StartAsync(db, FakeCurrentUser.Learner));

        Assert.Equal(ErrorMessages.LessonWordsNeedLanguage, error.Message);
        Assert.Equal(12, (await Reviews(db, FakeCurrentUser.Learner).GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct)).WordCount);
    }

    [Fact]
    public async Task WithoutALanguage_OnlyTheCardsOfThatCourseAreHidden_AndTheyComeBack()
    {
        await using var db = await CreateDbAsync();
        var language = await db.Languages.SingleAsync();
        db.WordLists.Add(new WordList
        {
            Code = "test", Name = "Bộ thử", Language = language,
            Entries = [new WordListEntry { OrderIndex = 1, Word = new Word { Language = language, Text = "w1" } }],
        });
        await db.SaveChangesAsync();
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);
        FakeCurrentUser[] users = [FakeCurrentUser.Learner, FakeCurrentUser.Author, FakeCurrentUser.Admin];
        var listId = (await db.WordLists.SingleAsync()).Id;
        foreach (var user in users)
        {
            await StartAsync(db, user, SeedIds.CppLesson2);
            await Reviews(db, user).StartWordListAsync(listId, new(DayStart), Ct);
        }
        async Task SetLanguageAsync(Guid? id)
        {
            (await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).LanguageId = id;
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
        }

        // Taken away while somebody else saved the words: the rule in SaveCourseAsync cannot see that.
        await SetLanguageAsync(null);
        foreach (var user in users)
        {
            Assert.Equal(["w1"], (await DueAsync(db, user)).Cards.Select(c => c.Word.Text));
            Assert.Empty(await CoursesAsync(db, user));
            Assert.Equal(0, (await DueAsync(db, user, courseId: SeedIds.CppCourse)).Total);
        }

        await SetLanguageAsync(language.Id);
        foreach (var user in users)
        {
            Assert.Equal(["b01", "b02", "w1"], (await DueAsync(db, user)).Cards.Select(c => c.Word.Text).Order());
            Assert.Equal(SeedIds.CppCourse, Assert.Single(await CoursesAsync(db, user)).CourseId);
        }
    }

    [Fact]
    public async Task Cards_CarryTheTextsAndTheCourse()
    {
        await using var db = await CreateDbAsync();
        await StartAsync(db, FakeCurrentUser.Learner);

        var card = (await DueAsync(db, FakeCurrentUser.Learner)).Cards[0];

        var title = await db.Courses.Where(c => c.Id == SeedIds.CppCourse).Select(c => c.Title).SingleAsync();
        Assert.Equal((SeedIds.CppCourse, title), (card.CourseId, card.CourseTitle));
        Assert.Equal(
            new ReviewWordResponse(card.Word.Id, "zh", "ltr", "Noto", "zh-CN", "a01", null, "zh-Hant", "Noto TC", "r1", "nghĩa 1", card.Word.MeaningsEn, "ví dụ 1"),
            card.Word);
        Assert.Empty(card.Word.MeaningsEn);

        var saved = await Reviews(db, FakeCurrentUser.Learner).SubmitAsync(card.Id, Good(), Ct);
        Assert.Equal((1, "a01", SeedIds.CppCourse), (saved.Reps, saved.Word.Text, saved.CourseId));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Cards_AreHidden_WhileTheCourseCannotBeOpened_AndComeBack(bool draft)
    {
        await using var db = await CreateDbAsync();
        await StartAsync(db, FakeCurrentUser.Learner);
        var cardId = (await DueAsync(db, FakeCurrentUser.Learner)).Cards[0].Id;
        var course = await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
        Assert.Equal((10, 10), (await CoursesAsync(db, FakeCurrentUser.Learner)).Select(c => (c.StartedCount, c.DueCount)).Single());

        if (draft)
            course.Status = CourseStatus.Draft;
        else
            db.Enrollments.RemoveRange(await db.Enrollments.Where(e => e.UserId == SeedIds.Learner).ToListAsync());
        await db.SaveChangesAsync();

        Assert.Equal(0, (await DueAsync(db, FakeCurrentUser.Learner)).Total);
        Assert.Empty(await CoursesAsync(db, FakeCurrentUser.Learner));
        await Assert.ThrowsAsync<NotFoundException>(() => Reviews(db, FakeCurrentUser.Learner).SubmitAsync(cardId, Good(), Ct));
        Assert.Equal(10, await db.ReviewCards.CountAsync());

        course.Status = CourseStatus.Published;
        if (!draft)
            db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        Assert.Equal(10, (await DueAsync(db, FakeCurrentUser.Learner)).Total);
        Assert.Equal(1, (await Reviews(db, FakeCurrentUser.Learner).SubmitAsync(cardId, Good(), Ct)).Reps);
    }

    [Fact]
    public async Task Cards_StayVisible_WhenTheLessonIsLockedAgain()
    {
        await using var db = await CreateDbAsync();
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);
        await StartAsync(db, FakeCurrentUser.Learner, SeedIds.CppLesson2);
        db.LessonProgress.RemoveRange(await db.LessonProgress.ToListAsync());
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(db, FakeCurrentUser.Learner, SeedIds.CppLesson2));

        Assert.Equal(2, (await DueAsync(db, FakeCurrentUser.Learner)).Total);
    }

    [Fact]
    public async Task OwnersOnlySkipEnrollmentWhileTheyAreAuthors()
    {
        await using var db = await CreateDbAsync();
        await StartAsync(db, FakeCurrentUser.Author);
        var demoted = new FakeCurrentUser(SeedIds.Author, UserRole.Learner);

        Assert.Equal(10, (await DueAsync(db, FakeCurrentUser.Author)).Total);
        Assert.Equal(0, (await DueAsync(db, demoted)).Total);
    }

    [Fact]
    public async Task Cards_ArePrivate_EvenFromTheCourseOwnerAndAdmin()
    {
        await using var db = await CreateDbAsync();
        await StartAsync(db, FakeCurrentUser.Learner);
        var cardId = (await DueAsync(db, FakeCurrentUser.Learner)).Cards[0].Id;

        foreach (var other in new[] { FakeCurrentUser.Author, FakeCurrentUser.Admin })
        {
            Assert.Equal(0, (await DueAsync(db, other, courseId: SeedIds.CppCourse)).Total);
            Assert.Empty(await CoursesAsync(db, other));
            Assert.Equal(0, (await Reviews(db, other).GetLessonAsync(SeedIds.CppLesson1, new(DayStart), Ct)).StartedCount);
            await Assert.ThrowsAsync<NotFoundException>(() => Reviews(db, other).SubmitAsync(cardId, Good(), Ct));
        }
        Assert.Empty(await db.ReviewLogs.ToListAsync());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Submit_IsNotFound_WhenTheAuthorDeletesTheWordMeanwhile(bool failForeignKey)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await SetUpAsync(other);
        await StartAsync(other, FakeCurrentUser.Learner);
        var cardId = (await DueAsync(other, FakeCurrentUser.Learner)).Cards[0].Id;
        var race = new BeforeFirstSave(async () =>
        {
            other.ReviewCards.Remove(await other.ReviewCards.SingleAsync(c => c.Id == cardId));
            await other.SaveChangesAsync();
            if (failForeignKey)
                throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));
        });
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        await Assert.ThrowsAsync<NotFoundException>(() => Reviews(db, FakeCurrentUser.Learner).SubmitAsync(cardId, Good(), Ct));
    }

    [Fact]
    public async Task Submit_IsNotFound_WhenTheCourseLosesItsLanguageMeanwhile()
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await SetUpAsync(other);
        await StartAsync(other, FakeCurrentUser.Learner);
        var cardId = (await DueAsync(other, FakeCurrentUser.Learner)).Cards[0].Id;
        var race = new BeforeFirstSave(async () =>
        {
            (await other.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse)).LanguageId = null;
            await other.SaveChangesAsync();
        });
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        await Assert.ThrowsAsync<NotFoundException>(() => Reviews(db, FakeCurrentUser.Learner).SubmitAsync(cardId, Good(), Ct));
    }
}
