// LỊCH SỬ THAY ĐỔI
// 2026-12-30: ngôn ngữ để rỗng là hợp lệ
// 2026-12-24: thêm test chuyển bài giữa các chương, hai người xóa cùng lúc
// 2026-12-23: thêm ca ngôn ngữ và Track của khóa học
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: UpsertLessonRequest không còn ProblemId

using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Courses.Validators;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Courses;

public class CourseManageServiceTests
{
    [Fact]
    public async Task AuthorBuildsCourseAndLearnerOnlySeesItAfterPublishing()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        await TestDb.AddLanguageAsync(db);
        var author = FakeCurrentUser.Author;
        var service = new CourseManageService(db, author, new CourseService(db, author));
        var publicCourses = new CourseService(db, FakeCurrentUser.Learner);
        var request = new UpsertCourseRequest("loops", "Loops", "", CourseLevel.Beginner, null, 1, true, "zh", " HSK ");
        var course = await service.SaveCourseAsync(null, request, ct);
        Assert.Equal(CourseStatus.Draft, course.Status);
        Assert.Equal(("zh", "Tiếng Trung", "HSK"), (course.LanguageCode, course.LanguageName, course.Track));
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
        await TestDb.AddLanguageAsync(db);
        var author = FakeCurrentUser.Author2;
        var service = new CourseManageService(db, author, new CourseService(db, author));
        var course = await service.SaveCourseAsync(null, new("new-course", "New course", "", CourseLevel.Beginner, null, 1, false, "zh", null), ct);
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

    [Fact]
    public async Task SaveLesson_MovesBetweenChaptersOfOneCourse_ButNotToAnotherCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        // An admin may edit both courses, so only the rule itself can stop the move.
        var service = new CourseManageService(db, FakeCurrentUser.Admin, new CourseService(db, FakeCurrentUser.Admin));
        var from = await db.Lessons.Where(l => l.Id == SeedIds.CppLesson1).Select(l => l.ChapterId).SingleAsync(ct);
        var to = await service.SaveChapterAsync(null, new(SeedIds.CppCourse, "Another chapter", 9), ct);

        await service.SaveLessonAsync(SeedIds.CppLesson1, new(to, "Moved", "", null, 1), ct);
        Assert.NotEqual(from, to);
        db.ChangeTracker.Clear();
        var error = await Assert.ThrowsAsync<BadRequestException>(
            () => service.SaveLessonAsync(SeedIds.CppLesson1, new(SeedIds.PythonChapter1, "Elsewhere", "", null, 1), ct));

        Assert.Equal(ErrorMessages.LessonCourseFixed, error.Message);
        await db.SaveChangesAsync(ct);
        var saved = await db.Lessons.AsNoTracking().SingleAsync(l => l.Id == SeedIds.CppLesson1, ct);
        Assert.Equal((to, "Moved"), (saved.ChapterId, saved.Title));
    }

    [Theory]
    [InlineData("course", ErrorMessages.CourseNotFound)]
    [InlineData("chapter", ErrorMessages.ChapterNotFound)]
    [InlineData("lesson", ErrorMessages.LessonNotFound)]
    public async Task Delete_IsNotFound_WhenSomeoneElseDeletesItFirst(string what, string message)
    {
        var ct = CancellationToken.None;
        var options = await TestDb.SeededOptionsAsync();
        await using var other = new AppDbContext(options.Options, TimeProvider.System);
        var chapterId = await other.Lessons.Where(l => l.Id == SeedIds.CppLesson1).Select(l => l.ChapterId).SingleAsync(ct);
        Task DeleteAsync(AppDbContext db)
        {
            var service = new CourseManageService(db, FakeCurrentUser.Admin, new CourseService(db, FakeCurrentUser.Admin));
            return what switch
            {
                "course" => service.DeleteCourseAsync(SeedIds.CppCourse, ct),
                "chapter" => service.DeleteChapterAsync(chapterId, ct),
                _ => service.DeleteLessonAsync(SeedIds.CppLesson1, ct),
            };
        }
        var race = new BeforeFirstSave(() => DeleteAsync(other));
        await using var db = new AppDbContext(options.AddInterceptors(race).Options, TimeProvider.System);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => DeleteAsync(db));

        Assert.Equal(message, error.Message);
    }

    [Fact]
    public async Task SaveCourse_ThrowsBadRequest_WhenLanguageDoesNotExist()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var author = FakeCurrentUser.Author;
        var service = new CourseManageService(db, author, new CourseService(db, author));

        await Assert.ThrowsAsync<BadRequestException>(() => service.SaveCourseAsync(
            null, new("new-course", "New course", "", CourseLevel.Beginner, null, 1, false, "xx", null), CancellationToken.None));
        Assert.DoesNotContain(db.Courses, c => c.Slug == "new-course");
    }

    [Fact]
    public async Task OldCourseWithoutLanguage_IsStillListed()
    {
        await using var db = await TestDb.CreateSeededAsync();

        var courses = await new CourseService(db, FakeCurrentUser.Guest).GetPublishedAsync(CancellationToken.None);

        Assert.Equal(2, courses.Count);
        Assert.All(courses, c => Assert.Null(c.LanguageCode));
    }

    [Theory]
    [InlineData(null, null, false)]
    [InlineData("", null, true)] // no language
    [InlineData("zh", null, true)]
    [InlineData("zh", 50, true)]
    [InlineData("zh", 51, false)]
    public void CourseValidator_RequiresAChoiceOfLanguage_AndLimitsTrack(string? language, int? trackLength, bool valid)
    {
        var track = trackLength is { } length ? new string('a', length) : null;
        var request = new UpsertCourseRequest("slug", "Title", "", CourseLevel.Beginner, null, 1, false, language, track);

        Assert.Equal(valid, new UpsertCourseRequestValidator().Validate(request).IsValid);
    }
}
