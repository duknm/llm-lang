// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: hồ sơ chỉ còn tài khoản và khóa đang học; tiến độ dùng LessonProgress, bỏ các ca bài nộp

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;
using Llm.Application.Users;
using Llm.Domain.Entities;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Users;

public class UserProfileServiceTests
{
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid DraftCourse = Guid.Parse("20000000-0000-0000-0000-000000000003");

    private static UserProfileService Service(AppDbContext db, FakeCurrentUser user) =>
        new(db, user, new CourseService(db, user));

    private static Task<Guid> FirstPythonLessonIdAsync(AppDbContext db) =>
        db.Lessons.Where(l => l.ChapterId == SeedIds.PythonChapter1).OrderBy(l => l.OrderIndex).Select(l => l.Id).FirstAsync();

    [Fact]
    public async Task GetMyProfile_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            Service(db, FakeCurrentUser.Guest).GetMyProfileAsync(CancellationToken.None));
    }

    [Fact]
    public async Task GetMyProfile_EnrolledCourses_IncludesEnrolledOrProgressedPublishedCourses()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        // Not enrolled, but completed a lesson of the Python course.
        await TestDb.AddProgressAsync(db, SeedIds.Learner, await FirstPythonLessonIdAsync(db));
        // Enrolled in a draft course: hidden from learners.
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = DraftCourse });
        await db.SaveChangesAsync(ct);
        var service = Service(db, FakeCurrentUser.Learner);

        var profile = await service.GetMyProfileAsync(ct);
        Assert.Equal(SeedIds.Learner, profile.User.Id);
        var progressed = Assert.Single(profile.EnrolledCourses);
        Assert.Equal(PythonCourse, progressed.Id);
        Assert.False(progressed.IsEnrolled);
        Assert.Equal(1, progressed.CompletedLessons);

        // Enrolled without progress.
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Learner, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync(ct);

        var courses = (await service.GetMyProfileAsync(ct)).EnrolledCourses;
        Assert.Equal([SeedIds.CppCourse, PythonCourse], courses.Select(c => c.Id));
        Assert.True(courses[0].IsEnrolled);
        Assert.Equal(0, courses[0].CompletedLessons);
    }

    [Fact]
    public async Task GetMyProfile_EnrolledCourses_IsEmpty_WhenNotEnrolledAndNoProgress()
    {
        await using var db = await TestDb.CreateSeededAsync();
        // Progress of another user must not leak into this profile.
        await TestDb.AddProgressAsync(db, SeedIds.Admin, await FirstPythonLessonIdAsync(db));
        db.Enrollments.Add(new Enrollment { UserId = SeedIds.Admin, CourseId = SeedIds.CppCourse });
        await db.SaveChangesAsync();

        var profile = await Service(db, FakeCurrentUser.Learner).GetMyProfileAsync(CancellationToken.None);

        Assert.Equal(SeedIds.Learner, profile.User.Id);
        Assert.Empty(profile.EnrolledCourses);
    }
}
