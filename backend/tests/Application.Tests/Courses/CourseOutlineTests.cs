using CodeForge.Application.Courses;
using CodeForge.Application.Tests.TestSupport;
using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;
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
        var theory = new Lesson { ChapterId = chapterId, Title = "Lý thuyết", ContentMarkdown = "# Lý thuyết", OrderIndex = 9 };
        db.Lessons.Add(theory);
        // Learner: AC + theory progress + manual progress on a problem lesson (must not count).
        db.LessonProgress.AddRange(
            new LessonProgress { UserId = SeedIds.Learner, LessonId = theory.Id },
            new LessonProgress { UserId = SeedIds.Learner, LessonId = SeedIds.CppLesson2 });
        db.Submissions.AddRange(
            Submission(SeedIds.Learner, SeedIds.HelloProblem, SubmissionStatus.Done, Verdict.AC),
            Submission(SeedIds.Learner, SeedIds.HelloProblem, SubmissionStatus.Done, Verdict.AC),
            // Minh: one AC, one WA, one AC still Judging (must not count).
            Submission(Minh, SeedIds.Sum2Problem, SubmissionStatus.Done, Verdict.AC),
            Submission(Minh, SeedIds.HelloProblem, SubmissionStatus.Done, Verdict.WA),
            Submission(Minh, SeedIds.HelloProblem, SubmissionStatus.Judging, Verdict.AC));
        await db.SaveChangesAsync(ct);

        var outline = await CourseOutline.GetLessonsAsync(db, SeedIds.CppCourse, ct);
        var lessons = outline.Select(l => (l.Id, l.ProblemId)).ToList();
        Guid[] users = [SeedIds.Learner, Minh, Linh, SeedIds.Admin];

        var byUser = await CourseOutline.GetCompletedLessonIdsByUserAsync(db, users, lessons, ct);

        Assert.Equal(users.Order(), byUser.Keys.Order());
        foreach (var userId in users)
        {
            var single = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, lessons, ct);
            Assert.True(single.SetEquals(byUser[userId]), $"Mismatch for user {userId}");
        }
        Assert.True(byUser[SeedIds.Learner].SetEquals([SeedIds.CppLesson1, theory.Id]));
        Assert.True(byUser[Minh].SetEquals([SeedIds.CppLesson2]));
        Assert.Empty(byUser[Linh]);
    }

    private static Submission Submission(Guid userId, Guid problemId, SubmissionStatus status, Verdict? verdict) => new()
    {
        UserId = userId,
        ProblemId = problemId,
        Language = ProgrammingLanguage.Cpp,
        SourceCode = "int main() {}",
        Status = status,
        Verdict = verdict,
    };
}
