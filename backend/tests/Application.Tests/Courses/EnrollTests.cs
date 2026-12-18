// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Courses;

public class EnrollTests
{
    [Fact]
    public async Task Enroll_ThrowsUnauthorized_ForGuest()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<UnauthorizedException>(() =>
            new CourseService(db, FakeCurrentUser.Guest).EnrollAsync(SeedIds.CppCourseSlug, CancellationToken.None));
        Assert.Empty(await db.Enrollments.ToListAsync());
    }

    [Theory]
    [InlineData(SeedIds.DraftCourseSlug)]
    [InlineData("khong-ton-tai")]
    public async Task Enroll_ThrowsNotFound_ForDraftOrMissingCourse_WhenViewerIsLearner(string slug)
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<NotFoundException>(() =>
            new CourseService(db, FakeCurrentUser.Learner).EnrollAsync(slug, CancellationToken.None));
        Assert.Empty(await db.Enrollments.ToListAsync());
    }

    [Fact]
    public async Task Enroll_IsIdempotent_AndIsReflectedInCourseDetailAndList()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var service = new CourseService(db, FakeCurrentUser.Learner);

        Assert.True((await service.EnrollAsync(SeedIds.CppCourseSlug, ct)).Enrolled);
        Assert.True((await service.EnrollAsync(SeedIds.CppCourseSlug, ct)).Enrolled);

        var enrollment = Assert.Single(await db.Enrollments.ToListAsync());
        Assert.Equal(SeedIds.Learner, enrollment.UserId);
        Assert.Equal(SeedIds.CppCourse, enrollment.CourseId);

        Assert.True((await service.GetBySlugAsync(SeedIds.CppCourseSlug, ct)).IsEnrolled);
        Assert.False((await service.GetBySlugAsync(SeedIds.PythonCourseSlug, ct)).IsEnrolled);
        var list = await service.GetPublishedAsync(ct);
        Assert.True(list.Single(c => c.Slug == SeedIds.CppCourseSlug).IsEnrolled);
        Assert.False(list.Single(c => c.Slug == SeedIds.PythonCourseSlug).IsEnrolled);

        var otherLearner = new CourseService(db, new FakeCurrentUser(Guid.Parse("10000000-0000-0000-0000-000000000004"), UserRole.Learner));
        Assert.False((await otherLearner.GetBySlugAsync(SeedIds.CppCourseSlug, ct)).IsEnrolled);
    }
}
