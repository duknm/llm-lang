// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm test bỏ qua lỗi lưu chỉ khi tiến độ đã có
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ các ca bài học có bài tập; thêm ca tự đánh dấu xong mở khóa bài kế tiếp

using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Lessons;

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
        Assert.False(lesson.IsCompleted);
    }

    [Fact]
    public async Task Complete_ThrowsForbidden_WhenAnEarlierLessonIsIncomplete()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson2);
        var chapterId = await db.Lessons.Where(l => l.Id == SeedIds.CppLesson2).Select(l => l.ChapterId).SingleAsync();
        var theory = new Lesson { ChapterId = chapterId, Title = "Lý thuyết", ContentMarkdown = "# Lý thuyết", OrderIndex = 9 };
        db.Lessons.Add(theory);
        await db.SaveChangesAsync();
        var service = new LessonService(db, FakeCurrentUser.Learner);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(theory.Id, CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.CompleteAsync(theory.Id, CancellationToken.None));
        Assert.DoesNotContain(await db.LessonProgress.ToListAsync(), p => p.LessonId == theory.Id);
    }

    [Fact]
    public async Task Complete_MarksFirstLessonDone_AndUnlocksNext_WhenSequentialLock()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, SeedIds.Learner, SeedIds.CppCourse);
        var service = new LessonService(db, FakeCurrentUser.Learner);

        var result = await service.CompleteAsync(SeedIds.CppLesson1, CancellationToken.None);

        Assert.True(result.Completed);
        Assert.True((await service.GetAsync(SeedIds.CppLesson1, CancellationToken.None)).IsCompleted);
        Assert.Equal(SeedIds.CppLesson2, (await service.GetAsync(SeedIds.CppLesson2, CancellationToken.None)).Id);
    }

    [Fact]
    public async Task Complete_WritesProgressOnce_WhenCalledTwice()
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

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Complete_IgnoresAFailedSave_OnlyWhenTheProgressIsThere(bool wasFaster)
    {
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        await EnrollAsync(other, SeedIds.Learner, SeedIds.CppCourse);
        await using var db = new AppDbContext(options.AddInterceptors(new BeforeFirstSave(async () =>
        {
            if (wasFaster)
                await TestDb.AddProgressAsync(other, SeedIds.Learner, SeedIds.CppLesson1);
            throw new DbUpdateException("save failed");
        })).Options, TimeProvider.System);
        var service = new LessonService(db, FakeCurrentUser.Learner);

        if (wasFaster)
            Assert.True((await service.CompleteAsync(SeedIds.CppLesson1, CancellationToken.None)).Completed);
        else
            await Assert.ThrowsAsync<DbUpdateException>(() => service.CompleteAsync(SeedIds.CppLesson1, CancellationToken.None));
    }
}
