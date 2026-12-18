// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bài đầu tính xong bằng LessonProgress thay cho bài nộp AC

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Tests.TestSupport;

namespace Llm.Application.Tests.Courses;

public class CourseServiceTests
{
    [Fact]
    public async Task GetPublished_ExcludesDraftCourses()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var courses = await new CourseService(db, FakeCurrentUser.Admin).GetPublishedAsync(CancellationToken.None);

        Assert.Equal([SeedIds.CppCourseSlug, SeedIds.PythonCourseSlug], courses.Select(c => c.Slug));
    }

    [Fact]
    public async Task GetBySlug_ThrowsNotFound_ForDraftCourse_WhenViewerIsLearner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        await Assert.ThrowsAsync<NotFoundException>(() =>
            new CourseService(db, FakeCurrentUser.Learner).GetBySlugAsync(SeedIds.DraftCourseSlug, CancellationToken.None));
    }

    [Fact]
    public async Task GetBySlug_ReturnsDraftCourse_WhenViewerIsOwner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var course = await new CourseService(db, FakeCurrentUser.Author2).GetBySlugAsync(SeedIds.DraftCourseSlug, CancellationToken.None);

        Assert.Equal(SeedIds.DraftCourseSlug, course.Slug);
    }

    [Fact]
    public async Task GetBySlug_LocksLessonsAfterFirstIncomplete_WhenSequentialLock()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await TestDb.AddProgressAsync(db, SeedIds.Learner, SeedIds.CppLesson1);

        var course = await new CourseService(db, FakeCurrentUser.Learner).GetBySlugAsync(SeedIds.CppCourseSlug, CancellationToken.None);
        var lessons = course.Chapters.SelectMany(ch => ch.Lessons).ToList();

        Assert.Equal([true, false, false, false, false], lessons.Select(l => l.IsCompleted));
        Assert.Equal([false, false, true, true, true], lessons.Select(l => l.IsLocked));
        Assert.Equal(1, course.CompletedLessons);
        Assert.Equal(20, course.ProgressPercent);
    }

    [Fact]
    public async Task GetBySlug_DoesNotLockLessons_WhenViewerIsOwner()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var course = await new CourseService(db, FakeCurrentUser.Author).GetBySlugAsync(SeedIds.CppCourseSlug, CancellationToken.None);

        Assert.All(course.Chapters.SelectMany(ch => ch.Lessons), l => Assert.False(l.IsLocked));
    }
}
