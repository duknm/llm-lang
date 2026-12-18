// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.*, email mẫu sang @example.com
// 2026-12-18: tiến độ học viên tính từ LessonProgress; bỏ kiểm tra bài nộp gần nhất

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;

namespace Llm.Application.Tests.Courses;

public class CourseLearnersTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly DateTime T0 = new(2026, 12, 6, 8, 0, 0, DateTimeKind.Utc);

    private static CourseManageService Service(AppDbContext db, FakeCurrentUser user) =>
        new(db, user, new CourseService(db, user));

    [Fact]
    public async Task GetLearners_ThrowsForbidden_ForLearner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service(db, FakeCurrentUser.Learner).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ThrowsForbidden_WhenAuthorDoesNotOwnCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service(db, FakeCurrentUser.Author2).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ThrowsNotFound_ForMissingCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<NotFoundException>(() =>
            Service(db, FakeCurrentUser.Admin).GetLearnersAsync(Guid.NewGuid(), CancellationToken.None));
    }

    [Fact]
    public async Task GetLearners_ReturnsProgress_ForOwnerAndAdmin()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        db.Enrollments.AddRange(
            new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse, CreatedAt = T0 },
            new Enrollment { UserId = Minh, CourseId = SeedIds.CppCourse, CreatedAt = T0.AddMinutes(1) },
            new Enrollment { UserId = Linh, CourseId = SeedIds.CppCourse, CreatedAt = T0.AddMinutes(2) },
            new Enrollment { UserId = SeedIds.Admin, CourseId = PythonCourse, CreatedAt = T0 });
        db.LessonProgress.AddRange(
            new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson1 },
            new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson2 },
            new LessonProgress { UserId = Minh, LessonId = SeedIds.CppLesson1 });
        await db.SaveChangesAsync(ct);

        var learners = await Service(db, FakeCurrentUser.Admin).GetLearnersAsync(SeedIds.CppCourse, ct);

        Assert.Equal([SeedIds.Learner, Minh, Linh], learners.Select(l => l.UserId));
        Assert.All(learners, l => Assert.Equal(5, l.TotalLessons));

        var learner = learners[0];
        Assert.Equal("learner@example.com", learner.Email);
        Assert.Equal(T0, learner.EnrolledAt);
        Assert.Equal(2, learner.CompletedLessons);
        Assert.Equal(40, learner.ProgressPercent);

        Assert.Equal(1, learners[1].CompletedLessons);
        Assert.Equal(20, learners[1].ProgressPercent);
        Assert.Equal(0, learners[2].ProgressPercent);

        var ownerView = await Service(db, FakeCurrentUser.Author).GetLearnersAsync(SeedIds.CppCourse, ct);
        Assert.Equal(learners, ownerView);
    }

    [Fact]
    public async Task GetLearners_ReturnsEmpty_WhenNobodyEnrolled()
    {
        await using var db = await TestDb.CreateSeededAsync();

        Assert.Empty(await Service(db, FakeCurrentUser.Author).GetLearnersAsync(SeedIds.CppCourse, CancellationToken.None));
    }
}
