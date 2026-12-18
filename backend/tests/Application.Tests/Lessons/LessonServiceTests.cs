using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Lessons;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Lessons;

public class LessonServiceTests
{
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");

    private static async Task EnrollAsync(AppDbContext db, Guid userId, Guid courseId)
    {
        db.Enrollments.Add(new Enrollment { UserId = userId, CourseId = courseId });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Get_ThrowsForbidden_WhenLearnerNotEnrolled()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, CancellationToken.None));
    }

    [Fact]
    public async Task Complete_ThrowsForbidden_WhenLearnerNotEnrolled()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new LessonService(db, FakeCurrentUser.Learner).CompleteAsync(SeedIds.CppLesson1, CancellationToken.None));
        Assert.Empty(await db.LessonProgress.ToListAsync());
    }

    [Fact]
    public async Task Get_AllowsOwnerAndAdmin_WithoutEnrollment()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var ownerView = await new LessonService(db, FakeCurrentUser.Author).GetAsync(SeedIds.CppLesson1, CancellationToken.None);
        var adminView = await new LessonService(db, FakeCurrentUser.Admin).GetAsync(SeedIds.CppLesson1, CancellationToken.None);

        Assert.Equal(SeedIds.CppLesson1, ownerView.Id);
        Assert.Equal(SeedIds.CppLesson1, adminView.Id);
    }

    [Fact]
    public async Task Get_ThrowsForbidden_WhenPreviousLessonIncomplete()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson2, CancellationToken.None));
    }

    [Fact]
    public async Task Get_ReturnsPositionAndNeighbours()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);

        var lesson = await new LessonService(db, FakeCurrentUser.Learner).GetAsync(SeedIds.CppLesson1, CancellationToken.None);

        Assert.Equal(1, lesson.LessonPosition);
        Assert.Equal(5, lesson.TotalCourseLessons);
        Assert.Null(lesson.PrevLessonId);
        Assert.Equal(SeedIds.CppLesson2, lesson.NextLessonId);
        Assert.Equal("HELLO", lesson.ProblemCode);
        Assert.False(lesson.IsCompleted);
    }

    [Fact]
    public async Task Complete_ThrowsForbidden_WhenAnEarlierLessonIsIncomplete()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);
        await TestDb.AddAcceptedSubmissionAsync(db, SeedIds.Learner, SeedIds.Sum2Problem);
        var chapterId = await db.Lessons.Where(l => l.Id == SeedIds.CppLesson2).Select(l => l.ChapterId).SingleAsync();
        var theory = new Lesson { ChapterId = chapterId, Title = "Lý thuyết", ContentMarkdown = "# Lý thuyết", OrderIndex = 9 };
        db.Lessons.Add(theory);
        await db.SaveChangesAsync();
        var service = new LessonService(db, FakeCurrentUser.Learner);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(theory.Id, CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.CompleteAsync(theory.Id, CancellationToken.None));
        Assert.Empty(await db.LessonProgress.ToListAsync());
    }

    [Fact]
    public async Task Complete_ReturnsFalseAndWritesNothing_WhenLessonHasProblemWithoutAc()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);

        var result = await new LessonService(db, FakeCurrentUser.Learner).CompleteAsync(SeedIds.CppLesson1, CancellationToken.None);

        Assert.False(result.Completed);
        Assert.Empty(await db.LessonProgress.ToListAsync());
    }

    [Fact]
    public async Task Complete_ReturnsTrue_WhenLessonHasProblemWithAc()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);
        await TestDb.AddAcceptedSubmissionAsync(db, SeedIds.Learner, SeedIds.HelloProblem);

        var result = await new LessonService(db, FakeCurrentUser.Learner).CompleteAsync(SeedIds.CppLesson1, CancellationToken.None);

        Assert.True(result.Completed);
    }

    [Fact]
    public async Task Get_IgnoresManualProgress_WhenLessonHasProblemWithoutAc()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);
        db.LessonProgress.Add(new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson1 });
        await db.SaveChangesAsync();
        var service = new LessonService(db, FakeCurrentUser.Learner);

        Assert.False((await service.GetAsync(SeedIds.CppLesson1, CancellationToken.None)).IsCompleted);
        Assert.False((await service.CompleteAsync(SeedIds.CppLesson1, CancellationToken.None)).Completed);
    }

    [Fact]
    public async Task Complete_WritesProgressOnce_WhenLessonHasNoProblem()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, PythonCourse);
        var theory = new Lesson { ChapterId = SeedIds.PythonChapter1, Title = "Lý thuyết", ContentMarkdown = "# Lý thuyết", OrderIndex = 9 };
        db.Lessons.Add(theory);
        await db.SaveChangesAsync();
        var service = new LessonService(db, FakeCurrentUser.Learner);

        var first = await service.CompleteAsync(theory.Id, CancellationToken.None);
        var second = await service.CompleteAsync(theory.Id, CancellationToken.None);

        Assert.True(first.Completed);
        Assert.True(second.Completed);
        Assert.Single(await db.LessonProgress.Where(p => p.LessonId == theory.Id).ToListAsync());
    }
}
