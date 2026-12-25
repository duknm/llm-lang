// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Reviews;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Llm.Application.Tests.Courses;

/// <summary>When codes are made, kept and replaced, and what removing a learner leaves behind.</summary>
public class InviteCodeTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static CourseManageService Manage(AppDbContext db, FakeCurrentUser? user = null) =>
        new(db, user ?? FakeCurrentUser.Author, new CourseService(db, user ?? FakeCurrentUser.Author));

    private static UpsertCourseRequest Request(string slug, CourseVisibility? visibility) =>
        new(slug, "Khóa thử", "", CourseLevel.Beginner, null, 1, false, "zh", null, visibility);

    private static Task<string?> StoredCodeAsync(AppDbContext db, Guid id) =>
        db.Courses.AsNoTracking().Where(c => c.Id == id).Select(c => c.InviteCode).SingleAsync();

    [Fact]
    public void Generate_UsesOnlyCharactersThatAreEasyToTellApart()
    {
        var codes = Enumerable.Range(0, 1000).Select(_ => InviteCode.Generate()).ToList();

        Assert.All(codes, code => Assert.Equal(code, InviteCode.Normalize(code)));
        Assert.Equal(1000, codes.Distinct().Count());
        Assert.DoesNotContain(InviteCode.Alphabet, c => "01OIL".Contains(c));
        Assert.Equal(InviteCode.Alphabet.Length, codes.SelectMany(c => c).Distinct().Count());
    }

    [Theory]
    [InlineData("abcde-23456", "ABCDE23456")]
    [InlineData("AB CDE\u00a0234—56", "ABCDE23456")]
    [InlineData("ABCDE2345", null)]
    [InlineData("ABCDE234567", null)]
    [InlineData("ABCDE2345O", null)]
    [InlineData("ABCDE2345\0", null)]
    [InlineData("---", null)]
    public void Normalize(string typed, string? expected) => Assert.Equal(expected, InviteCode.Normalize(typed));

    [Fact]
    public async Task Save_MakesACodeTheFirstTime_AndUsesItAgainLater()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await TestDb.AddLanguageAsync(db);

        var course = await Manage(db).SaveCourseAsync(null, Request("thu", null), Ct);
        Assert.Equal(CourseVisibility.Public, course.Visibility);
        Assert.Null(await StoredCodeAsync(db, course.Id));

        Assert.Equal(CourseVisibility.Private, (await Manage(db).SaveCourseAsync(course.Id, Request("thu", CourseVisibility.Private), Ct)).Visibility);
        var code = (await Manage(db).GetInviteCodeAsync(course.Id, Ct)).Code;
        Assert.Equal(code, InviteCode.Normalize(code));

        await Manage(db).SaveCourseAsync(course.Id, Request("thu", null), Ct);
        Assert.Equal(code, (await Manage(db).GetInviteCodeAsync(course.Id, Ct)).Code);
        await Manage(db).SaveCourseAsync(course.Id, Request("thu", CourseVisibility.Public), Ct);
        Assert.Equal(code, await StoredCodeAsync(db, course.Id));
        await Manage(db).SaveCourseAsync(course.Id, Request("thu", CourseVisibility.Private), Ct);
        Assert.Equal(code, (await Manage(db).GetInviteCodeAsync(course.Id, Ct)).Code);
    }

    /// <summary>Fails saves the way PostgreSQL does after someone else took the code (or the slug) that is being saved.</summary>
    private class FailingSaves(DbContextOptions<AppDbContext> otherOptions, int failures, Func<Course, Course?> taken) : SaveChangesInterceptor
    {
        public static readonly DbUpdateException Error = new("save failed");
        public List<string?> Codes { get; } = [];

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            var course = eventData.Context!.ChangeTracker.Entries<Course>().Single().Entity;
            Codes.Add(course.InviteCode);
            if (Codes.Count > failures)
                return result;
            if (taken(course) is { } other)
            {
                await using var db = new AppDbContext(otherOptions, TimeProvider.System);
                db.Courses.Add(other);
                await db.SaveChangesAsync(cancellationToken);
            }
            throw Error;
        }
    }

    private static async Task<(AppDbContext Db, FailingSaves Saves)> CreateFailingAsync(
        int failures, Func<Course, Course?> taken, Func<AppDbContext, Task>? arrange = null)
    {
        var options = await TestDb.SeededOptionsAsync();
        var plain = options.Options;
        await using (var db = new AppDbContext(plain, TimeProvider.System))
        {
            await TestDb.AddLanguageAsync(db);
            if (arrange is not null)
                await arrange(db);
            await db.SaveChangesAsync();
        }
        var saves = new FailingSaves(plain, failures, taken);
        return (new AppDbContext(options.AddInterceptors(saves).Options, TimeProvider.System), saves);
    }

    private static Course WithSameCode(Course course) =>
        new() { OwnerId = SeedIds.Author2, Slug = $"khac-{Guid.NewGuid():N}", InviteCode = course.InviteCode };

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task TakenCode_IsReplacedByAnother(bool isNew)
    {
        var (db, saves) = await CreateFailingAsync(2, WithSameCode);
        await using var _ = db;

        var course = await Manage(db).SaveCourseAsync(
            isNew ? null : SeedIds.CppCourse, Request("thu", CourseVisibility.Private), Ct);

        Assert.Equal(3, saves.Codes.Distinct().Count());
        Assert.Equal(saves.Codes[2], await StoredCodeAsync(db, course.Id));
    }

    [Fact]
    public async Task TakenCode_IsReplacedByAnother_WhenChangingTheCode()
    {
        var (db, saves) = await CreateFailingAsync(2, WithSameCode, arrange: async plain =>
        {
            var course = await plain.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
            (course.Visibility, course.InviteCode) = (CourseVisibility.Private, "ABCDE23456");
        });
        await using var _ = db;

        var changed = await Manage(db).ChangeInviteCodeAsync(SeedIds.CppCourse, Ct);

        Assert.Equal(3, saves.Codes.Distinct().Count());
        Assert.DoesNotContain("ABCDE23456", saves.Codes);
        Assert.Equal(saves.Codes[2], changed.Code);
    }

    [Fact]
    public async Task TakenCode_FailsAfterAFewTries()
    {
        var (db, saves) = await CreateFailingAsync(int.MaxValue, WithSameCode);
        await using var _ = db;

        var error = await Assert.ThrowsAsync<DbUpdateException>(
            () => Manage(db).SaveCourseAsync(null, Request("thu", CourseVisibility.Private), Ct));

        Assert.Same(FailingSaves.Error, error);
        Assert.Equal(5, saves.Codes.Distinct().Count());
    }

    [Fact]
    public async Task OtherErrors_AreNotRetried()
    {
        var (db, saves) = await CreateFailingAsync(int.MaxValue, _ => null);
        await using var _ = db;

        Assert.Same(FailingSaves.Error, await Assert.ThrowsAsync<DbUpdateException>(
            () => Manage(db).SaveCourseAsync(null, Request("thu", CourseVisibility.Private), Ct)));
        Assert.Single(saves.Codes);
    }

    [Fact]
    public async Task TakenSlug_IsAConflict_AndNotRetried()
    {
        var (db, saves) = await CreateFailingAsync(
            int.MaxValue, course => new Course { OwnerId = SeedIds.Author2, Slug = course.Slug, InviteCode = course.InviteCode });
        await using var _ = db;

        await Assert.ThrowsAsync<ConflictException>(
            () => Manage(db).SaveCourseAsync(null, Request("thu", CourseVisibility.Private), Ct));
        Assert.Single(saves.Codes);
    }

    [Theory]
    [InlineData("save")]
    [InlineData("change")]
    [InlineData("publish")]
    public async Task ACourseDeletedMeanwhile_IsNotFound(string action)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await TestDb.AddLanguageAsync(other);
        await Manage(other).SaveCourseAsync(SeedIds.CppCourse, Request("thu", CourseVisibility.Private), Ct);
        var race = new BeforeFirstSave(() => Manage(other).DeleteCourseAsync(SeedIds.CppCourse, Ct));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => action switch
        {
            "save" => Manage(db).SaveCourseAsync(SeedIds.CppCourse, Request("thu-2", null), Ct),
            "change" => Manage(db).ChangeInviteCodeAsync(SeedIds.CppCourse, Ct),
            _ => (Task)Manage(db).TogglePublishAsync(SeedIds.CppCourse, Ct),
        });
        Assert.Equal(ErrorMessages.CourseNotFound, error.Message);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Join_IsHonest_WhenTheEnrollmentCannotBeSaved(bool addedByAnotherClick)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var course = await other.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
        (course.Visibility, course.InviteCode) = (CourseVisibility.Private, "ABCDE23456");
        await other.SaveChangesAsync();
        var race = new BeforeFirstSave(async () =>
        {
            if (addedByAnotherClick)
                other.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
            else
                other.Courses.Remove(course);
            await other.SaveChangesAsync();
            throw new DbUpdateException("save failed");
        });
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);
        var join = new CourseService(db, FakeCurrentUser.Learner).JoinAsync(new("ABCDE23456"), Ct);

        if (addedByAnotherClick)
            Assert.Equal(SeedIds.CppCourseSlug, (await join).Slug);
        else
            Assert.Equal(ErrorMessages.InviteCodeInvalid, (await Assert.ThrowsAsync<NotFoundException>(() => join)).Message);
    }

    [Fact]
    public async Task RemoveLearner_KeepsWhatTheyDid_AndJoiningAgainShowsIt()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var course = await db.Courses.SingleAsync(c => c.Id == SeedIds.CppCourse);
        (course.LanguageId, course.Visibility, course.InviteCode) =
            ((await TestDb.AddLanguageAsync(db)).Id, CourseVisibility.Private, "ABCDE23456");
        var word = new LessonWord { LessonId = SeedIds.CppLesson1, Text = "猫", MeaningVi = "mèo", OrderIndex = 1 };
        var quiz = new Quiz { LessonId = SeedIds.CppLesson1, PassPercent = 80 };
        db.AddRange(word, quiz);
        db.ReviewCards.Add(new ReviewCard { UserId = SeedIds.Learner, LessonWordId = word.Id, DueAt = DateTime.UtcNow });
        db.QuizAttempts.Add(new QuizAttempt { UserId = SeedIds.Learner, QuizId = quiz.Id, CorrectCount = 1, TotalCount = 1, Passed = true });
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = course.Id });
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);
        db.ChangeTracker.Clear();
        var learner = new CourseService(db, FakeCurrentUser.Learner);
        var reviews = new ReviewService(db, FakeCurrentUser.Learner, TimeProvider.System, new LessonService(db, FakeCurrentUser.Learner));
        async Task<int> DueAsync() => (await reviews.GetDueAsync(new(DateTimeOffset.UtcNow.AddHours(12), null, null), Ct)).Total;
        Assert.Equal(1, await DueAsync());

        await Manage(db).RemoveLearnerAsync(course.Id, SeedIds.Learner, Ct);

        await Assert.ThrowsAsync<NotFoundException>(() => learner.GetBySlugAsync(course.Slug, Ct));
        Assert.Equal(0, await DueAsync());
        Assert.Equal((1, 1, 1), (await db.LessonProgress.CountAsync(), await db.QuizAttempts.CountAsync(), await db.ReviewCards.CountAsync()));
        Assert.Empty((await new CourseProgressService(db, FakeCurrentUser.Author).GetLearnersAsync(course.Id, Ct)).Learners);

        await learner.JoinAsync(new("ABCDE23456"), Ct);
        Assert.Equal(1, (await learner.GetBySlugAsync(course.Slug, Ct)).CompletedLessons);
        Assert.Equal(1, await DueAsync());
        var back = Assert.Single((await new CourseProgressService(db, FakeCurrentUser.Author).GetLearnersAsync(course.Id, Ct)).Learners);
        Assert.Equal(1, back.CompletedLessons);
        Assert.NotNull(back.LastActivityAt);
    }

    [Fact]
    public async Task RemoveLearner_OnlyWorksOnLearnersOfYourOwnClass()
    {
        await using var db = await TestDb.CreateSeededAsync();
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Author, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        Task RemoveAsync(FakeCurrentUser user, Guid learnerId) => Manage(db, user).RemoveLearnerAsync(SeedIds.CppCourse, learnerId, Ct);

        await Assert.ThrowsAsync<ForbiddenException>(() => RemoveAsync(FakeCurrentUser.Author2, SeedIds.Learner));
        await Assert.ThrowsAsync<ForbiddenException>(() => RemoveAsync(FakeCurrentUser.Learner, SeedIds.Learner));
        foreach (var notALearner in new[] { SeedIds.Author, SeedIds.Author2, Guid.NewGuid() })
        {
            var error = await Assert.ThrowsAsync<NotFoundException>(() => RemoveAsync(FakeCurrentUser.Author, notALearner));
            Assert.Equal(ErrorMessages.LearnerNotFound, error.Message);
        }
        Assert.Equal(2, await db.Enrollments.CountAsync());

        await RemoveAsync(FakeCurrentUser.Admin, SeedIds.Learner);
        Assert.Equal(SeedIds.Author, (await db.Enrollments.SingleAsync()).UserId);
    }
}
