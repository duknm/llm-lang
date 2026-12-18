// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: UpsertLessonRequest không còn ProblemId

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Enums;

namespace Llm.Application.Tests.Courses;

public class CourseManageServiceTests
{
    [Fact]
    public async Task AuthorBuildsCourseAndLearnerOnlySeesItAfterPublishing()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var author = FakeCurrentUser.Author;
        var service = new CourseManageService(db, author, new CourseService(db, author));
        var publicCourses = new CourseService(db, FakeCurrentUser.Learner);
        var request = new UpsertCourseRequest("loops", "Loops", "", CourseLevel.Beginner, null, 1, true);
        var course = await service.SaveCourseAsync(null, request, ct);
        Assert.Equal(CourseStatus.Draft, course.Status);
        await Assert.ThrowsAsync<NotFoundException>(() => publicCourses.GetBySlugAsync(course.Slug, ct));
        await Assert.ThrowsAsync<ConflictException>(() => service.SaveCourseAsync(null, request, ct));

        await service.SaveCourseAsync(course.Id, request with { Title = "Loops updated" }, ct);
        var chapterId = await service.SaveChapterAsync(null, new(course.Id, "First chapter", 1), ct);
        var lesson = new UpsertLessonRequest(chapterId, "First lesson", "# Lesson", null, 1);
        var lessonId = await service.SaveLessonAsync(null, lesson, ct);
        await service.SaveChapterAsync(chapterId, new(course.Id, "Updated chapter", 1), ct);
        await service.SaveLessonAsync(lessonId, lesson with { Title = "Updated lesson" }, ct);

        var published = await service.TogglePublishAsync(course.Id, ct);
        Assert.Equal(CourseStatus.Published, published.Status);
        var detail = await publicCourses.GetBySlugAsync(course.Slug, ct);
        Assert.Equal("Loops updated", detail.Title);
        var chapter = Assert.Single(detail.Chapters);
        Assert.Equal("Updated chapter", chapter.Title);
        Assert.Equal("Updated lesson", Assert.Single(chapter.Lessons).Title);
    }

    [Fact]
    public async Task AuthorCannotEditAnotherAuthorsContentOrMoveTheirLesson()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var author = FakeCurrentUser.Author2;
        var service = new CourseManageService(db, author, new CourseService(db, author));
        var course = await service.SaveCourseAsync(null, new("new-course", "New course", "", CourseLevel.Beginner, null, 1, false), ct);
        var chapterId = await service.SaveChapterAsync(null, new(course.Id, "New chapter", 1), ct);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAsync(SeedIds.CppCourse, ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.SaveLessonAsync(
            SeedIds.CppLesson1, new(chapterId, "Moved lesson", "", null, 1), ct));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteCourseAsync(SeedIds.CppCourse, ct));

        var demoted = new FakeCurrentUser(author.Id, UserRole.Learner);
        await Assert.ThrowsAsync<NotFoundException>(() => new CourseService(db, demoted).GetBySlugAsync(course.Slug, ct));
        var admin = FakeCurrentUser.Admin;
        var adminService = new CourseManageService(db, admin, new CourseService(db, admin));
        Assert.Equal(course.Id, (await adminService.GetAsync(course.Id, ct)).Id);
    }
}
