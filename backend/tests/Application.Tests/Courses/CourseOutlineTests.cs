// LỊCH SỬ THAY ĐỔI
// 2026-12-18: tiến độ chỉ từ LessonProgress; bỏ dữ liệu bài nộp

using CodeForge.Application.Courses;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Tests.Courses;

public class CourseOutlineTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");

    [Fact]
    public async Task GetCompletedLessonIdsByUser_MatchesSingleUserVersion_ForEveryUser()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var ct = CancellationToken.None;
        var chapterId = await db.Lessons.Where(l => l.Id == SeedIds.CppLesson1).Select(l => l.ChapterId).SingleAsync(ct);
        var extra = new Lesson { ChapterId = chapterId, Title = "Ôn tập", ContentMarkdown = "# Ôn tập", OrderIndex = 9 };
        db.Lessons.Add(extra);
        db.LessonProgress.AddRange(
            new LessonProgress { UserId = SeedIds.Learner, LessonId = extra.Id },
            new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson2 },
            new LessonProgress { UserId = Minh, LessonId = SeedIds.CppLesson1 });
        await db.SaveChangesAsync(ct);

        var outline = await CourseOutline.GetLessonsAsync(db, SeedIds.CppCourse, ct);
        var lessonIds = outline.Select(l => l.Id).ToList();
        Guid[] users = [SeedIds.Learner, Minh, Linh, SeedIds.Admin];

        var byUser = await CourseOutline.GetCompletedLessonIdsByUserAsync(db, users, lessonIds, ct);

        Assert.Equal(users.Order(), byUser.Keys.Order());
        foreach (var userId in users)
        {
            var single = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, lessonIds, ct);
            Assert.True(single.SetEquals(byUser[userId]), $"Mismatch for user {userId}");
        }
        Assert.True(byUser[SeedIds.Learner].SetEquals([SeedIds.CppLesson2, extra.Id]));
        Assert.True(byUser[Minh].SetEquals([SeedIds.CppLesson1]));
        Assert.Empty(byUser[Linh]);
    }
}
