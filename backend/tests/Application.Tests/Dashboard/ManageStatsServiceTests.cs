// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ kiểm tra số liệu bài tập, test, bài nộp, verdict, ngôn ngữ; giữ người dùng, khóa, bài học

using Llm.Application.Common.Exceptions;
using Llm.Application.Dashboard;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;

namespace Llm.Application.Tests.Dashboard;

public class ManageStatsServiceTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid DraftCourse = Guid.Parse("20000000-0000-0000-0000-000000000003");

    [Fact]
    public async Task Get_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            new ManageStatsService(db, FakeCurrentUser.Guest).GetAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Get_ThrowsForbidden_ForLearner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new ManageStatsService(db, FakeCurrentUser.Learner).GetAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Get_CountsWholeSystem_ForAdmin()
    {
        await using var db = await SeedEnrollmentsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Admin).GetAsync(CancellationToken.None);

        Assert.Equal("all", stats.Scope);
        Assert.Equal(6, stats.TotalUsers);
        Assert.Equal(3, stats.TotalLearners);
        Assert.Equal(2, stats.TotalAuthors);
        Assert.Equal(2, stats.PublishedCourses);
        Assert.Equal(1, stats.DraftCourses);
        Assert.Equal(8, stats.TotalLessons);
    }

    [Fact]
    public async Task Get_CountsOnlyOwnContent_ForAuthor()
    {
        await using var db = await SeedEnrollmentsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Author).GetAsync(CancellationToken.None);

        Assert.Equal("author", stats.Scope);
        // Learner is enrolled in both of the author's courses but counts once; Linh is in another author's course.
        Assert.Equal(2, stats.TotalUsers);
        Assert.Equal(2, stats.TotalLearners);
        Assert.Equal(2, stats.TotalAuthors); // system-wide
        Assert.Equal(2, stats.PublishedCourses);
        Assert.Equal(0, stats.DraftCourses);
        Assert.Equal(7, stats.TotalLessons);
    }

    [Fact]
    public async Task Get_CountsOnlyOwnContent_ForSecondAuthor()
    {
        await using var db = await SeedEnrollmentsAsync();

        var stats = await new ManageStatsService(db, FakeCurrentUser.Author2).GetAsync(CancellationToken.None);

        Assert.Equal(1, stats.TotalUsers);
        Assert.Equal(0, stats.PublishedCourses);
        Assert.Equal(1, stats.DraftCourses);
        Assert.Equal(1, stats.TotalLessons);
    }

    /// <summary>Author owns the two published courses; Author2 owns the draft course.</summary>
    private static async Task<AppDbContext> SeedEnrollmentsAsync()
    {
        var db = await TestDb.CreateSeededAsync();
        db.Enrollments.AddRange(
            new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse },
            new Enrollment { UserId = SeedIds.Learner, CourseId = PythonCourse },
            new Enrollment { UserId = Minh, CourseId = PythonCourse },
            new Enrollment { UserId = Linh, CourseId = DraftCourse });
        await db.SaveChangesAsync();
        return db;
    }
}
