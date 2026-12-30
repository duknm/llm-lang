// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm serverNow
// 2026-12-29: tạo file, bài tập về nhà phía người học

using Llm.Application.Assignments;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using static Llm.Application.Tests.Assignments.HomeworkClass;

namespace Llm.Application.Tests.Assignments;

public class AssignmentServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static Task NotFoundAsync(Func<Task> action) => Assert.ThrowsAsync<NotFoundException>(action);

    private static async Task RefusedAsync(string code, Func<Task> action) =>
        Assert.Equal(code, (await Assert.ThrowsAsync<ConflictException>(action)).Code);

    [Fact]
    public async Task List_HasEverythingToShow_ByDueTime()
    {
        var home = await CreateAsync();
        var later = await home.GiveAsync(f => f with { Title = "Later", DueAt = home.Due.AddDays(1), MaxAttempts = 3, ShowAnswersAfterDue = true });
        var first = await home.GiveAsync();
        await home.SubmitAsync(later, Learner, "AAB");
        await home.SetDueAsync(first, Learner, home.Due.AddHours(-1));

        await using var db = home.Db();
        var list = await home.Student(db, Learner).ListAsync(Ct);

        Assert.Equal([first, later], list.Select(a => a.Id));
        var (a, b) = (list[0], list[1]);
        Assert.Equal((CourseId, SeedIds.CppCourseSlug, "Homework", "Line 1\nLine 2"), (a.CourseId, a.CourseSlug, a.Title, a.Note));
        Assert.Equal((3, 50, 15), (a.QuestionCount, a.PassPercent, a.TimeLimitMinutes));
        Assert.Equal((home.Due.AddHours(-1), 0, AssignmentStatus.Waiting), (a.DueAt, a.AttemptCount, a.Status));
        Assert.Null(a.Latest);
        Assert.Null(a.AnswersOpenAt);
        Assert.Equal((3, 1, AssignmentStatus.OnTime), (b.MaxAttempts, b.AttemptCount, b.Status));
        Assert.Equal((2, 3, 66, true, home.Now), (b.Latest!.CorrectCount, b.Latest.TotalCount, b.Latest.ScorePercent, b.Latest.Passed, b.Latest.SubmittedAt));
        Assert.Equal(home.Due.AddDays(1).AddMinutes(2), b.AnswersOpenAt);
        Assert.All(list, item => Assert.Equal(home.Now, item.ServerNow));
    }

    [Theory]
    [InlineData(0, true, AssignmentStatus.OnTime)]
    [InlineData(120, true, AssignmentStatus.OnTime)]
    [InlineData(121, false, AssignmentStatus.Overdue)]
    public async Task DueTime_HasTwoMinutesOfGrace(int secondsAfterDue, bool isAccepted, AssignmentStatus status)
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        home.Clock.Now = home.Due.AddSeconds(secondsAfterDue);

        Assert.Equal(isAccepted ? null : ErrorCodes.AssignmentClosed, (await home.GetAsync(id, Learner)).RefusalCode);
        if (isAccepted)
        {
            Assert.Equal(3, (await home.QuizAsync(id, Learner)).Questions.Count);
            Assert.Equal(home.Now, (await home.SubmitAsync(id, Learner)).SubmittedAt);
        }
        else
        {
            await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.QuizAsync(id, Learner));
            await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.SubmitAsync(id, Learner));
        }
        Assert.Equal(status, (await home.GetAsync(id, Learner)).Status);
        var teacher = await home.ResultsAsync(id);
        Assert.Equal(status, teacher.Learners.Single(l => l.UserId == Learner).Status);
        // The same rule in the database.
        Assert.Equal(teacher.Learners.Count(l => l.Status == AssignmentStatus.Overdue), teacher.OverdueLearners);
        Assert.Equal(teacher.Learners.Count(l => l.Status == AssignmentStatus.Late), teacher.LateLearners);
    }

    [Fact]
    public async Task Late_IsForThoseWithoutAnAttempt_AndOnlyOnce()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { AllowLate = true });
        await home.SubmitAsync(id, Minh);
        home.Clock.Now = home.Due.AddDays(1);

        var before = await home.GetAsync(id, Learner);
        Assert.Equal((AssignmentStatus.Overdue, (string?)null, (long?)null), (before.Status, before.RefusalCode, before.ClosesInSeconds));
        await home.SubmitAsync(id, Learner);

        Assert.Equal(AssignmentStatus.Late, (await home.GetAsync(id, Learner)).Status);
        await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.SubmitAsync(id, Learner));
        await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.QuizAsync(id, Minh));
        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(id, Minh)).Status);
        Assert.Equal((2, 1, 1), ((await home.ItemAsync(id)).SubmittedLearners, (await home.ItemAsync(id)).LateLearners, (await home.ItemAsync(id)).OverdueLearners));
    }

    [Fact]
    public async Task ClosesInSeconds_OnlyWhenTheDueTimeEndsTheAttempt()
    {
        var home = await CreateAsync();
        var strict = await home.GiveAsync();
        var late = await home.GiveAsync(f => f with { AllowLate = true });
        home.Clock.Now = home.Due.AddSeconds(-90.5);

        Assert.Equal(90, (await home.GetAsync(strict, Learner)).ClosesInSeconds);
        Assert.Null((await home.GetAsync(late, Learner)).ClosesInSeconds);
        await home.SubmitAsync(late, Learner);
        // Whoever has submitted cannot submit again after the due time, so a second try ends with it.
        Assert.Equal(90, (await home.GetAsync(late, Learner)).ClosesInSeconds);
        home.Clock.Now = home.Due.AddSeconds(30);
        Assert.Equal(0, (await home.GetAsync(strict, Learner)).ClosesInSeconds);
    }

    [Fact]
    public async Task OwnDueTime_CountsInsteadOfTheCommonOne()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        await home.SetDueAsync(id, Learner, home.Due.AddDays(-1));
        await home.SetDueAsync(id, Minh, home.Due.AddDays(1));

        home.Clock.Now = home.Due.AddHours(-1);
        await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.SubmitAsync(id, Learner));
        home.Clock.Now = home.Due.AddHours(1);
        await RefusedAsync(ErrorCodes.AssignmentClosed, () => home.SubmitAsync(id, Linh));
        await home.SubmitAsync(id, Minh);
        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(id, Minh)).Status);
        Assert.Equal((0, 2), ((await home.ItemAsync(id)).LateLearners, (await home.ItemAsync(id)).OverdueLearners));
    }

    [Fact]
    public async Task AnExtension_TurnsLateIntoOnTime()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { AllowLate = true });
        home.Clock.Now = home.Due.AddHours(1);
        await home.SubmitAsync(id, Learner);
        Assert.Equal(AssignmentStatus.Late, (await home.GetAsync(id, Learner)).Status);

        await home.SetDueAsync(id, Learner, home.Due.AddHours(5));

        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(id, Learner)).Status);
        Assert.Null((await home.GetAsync(id, Learner)).RefusalCode);
    }

    [Fact]
    public async Task Attempts_AreCounted_AndRefusedWhenUsedUp()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { MaxAttempts = 2 });
        await home.SubmitAsync(id, Learner, "AAA");
        Assert.Null((await home.GetAsync(id, Learner)).RefusalCode);
        home.Clock.Now = home.Clock.Now.AddMinutes(1);
        await home.SubmitAsync(id, Learner, "ABB");

        await RefusedAsync(ErrorCodes.AttemptsUsedUp, () => home.SubmitAsync(id, Learner));
        await RefusedAsync(ErrorCodes.AttemptsUsedUp, () => home.QuizAsync(id, Learner));
        var mine = await home.GetAsync(id, Learner);
        Assert.Equal((2, ErrorCodes.AttemptsUsedUp, 33), (mine.AttemptCount, mine.RefusalCode, mine.Latest!.ScorePercent));
        await home.SubmitAsync(id, Minh);
        await using var db = home.Db();
        Assert.Equal([1, 2], await db.QuizAttempts.Where(a => a.UserId == Learner).OrderBy(a => a.Number).Select(a => a.Number!.Value).ToListAsync());
    }

    [Fact]
    public async Task Hidden_ForOthersDraftsAndUnpublishedCourses()
    {
        var home = await CreateAsync();
        var whole = await home.GiveAsync();
        var chosen = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Minh] });
        var draft = await home.GiveAsync(f => f with { SourceLessonId = null });

        await NotFoundAsync(() => home.GetAsync(chosen, Learner));
        await NotFoundAsync(() => home.QuizAsync(chosen, Learner));
        await NotFoundAsync(() => home.SubmitAsync(chosen, Learner));
        await NotFoundAsync(() => home.ResultAsync(chosen, Learner));
        await NotFoundAsync(() => home.GetAsync(draft, Learner));
        await NotFoundAsync(() => home.GetAsync(whole, SeedIds.Author2));
        // The owner is no learner, also when enrolled.
        await home.EnrollAsync(SeedIds.Author, home.Now);
        await NotFoundAsync(() => home.GetAsync(whole, SeedIds.Author));
        Assert.Equal(3, (await home.ResultsAsync(whole)).LearnerCount);
        await using (var db = home.Db())
        {
            Assert.Equal([whole], (await home.Student(db, Learner).ListAsync(Ct)).Select(a => a.Id));
            (await db.Courses.SingleAsync(c => c.Id == CourseId)).Status = CourseStatus.Draft;
            await db.SaveChangesAsync();
        }
        await NotFoundAsync(() => home.GetAsync(whole, Learner));
        await NotFoundAsync(() => home.SubmitAsync(whole, Learner));
        // The author still sees the class.
        Assert.Equal(3, (await home.ResultsAsync(whole)).LearnerCount);
    }

    [Fact]
    public async Task JoiningAfterTheDueTime_GivesNothingToDo_UnlessThereIsAnOwnDueTime()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        await home.LeaveAsync(Linh);
        await home.LeaveAsync(Minh);
        await home.EnrollAsync(Linh, home.Due);
        await home.EnrollAsync(Minh, home.Due.AddSeconds(1));
        home.Clock.Now = home.Due.AddDays(1);

        Assert.Equal(AssignmentStatus.Overdue, (await home.GetAsync(id, Linh)).Status);
        await NotFoundAsync(() => home.GetAsync(id, Minh));
        var before = await home.ResultsAsync(id);
        Assert.Equal((2, Minh), (before.LearnerCount, before.JoinedAfterDue.Single().UserId));

        await home.SetDueAsync(id, Minh, home.Due.AddDays(2));
        await home.SubmitAsync(id, Minh);
        var after = await home.ResultsAsync(id);
        Assert.Equal((3, 1, 0), (after.LearnerCount, after.SubmittedLearners, after.JoinedAfterDue.Count));
    }

    [Fact]
    public async Task LeavingHidesIt_AndComingBackShowsItAgain_WithWhatWasSubmitted()
    {
        var home = await CreateAsync();
        var whole = await home.GiveAsync();
        var chosen = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Learner, Minh] });
        await home.SubmitAsync(whole, Learner);
        await home.LeaveAsync(Learner);
        await home.LeaveAsync(Minh);
        await NotFoundAsync(() => home.GetAsync(whole, Learner));
        await NotFoundAsync(() => home.ResultAsync(whole, Learner));
        Assert.Equal((1, 0, 1), ((await home.ItemAsync(whole)).LearnerCount, (await home.ItemAsync(whole)).SubmittedLearners, (await home.ItemAsync(whole)).LearnersWithAttempts));

        home.Clock.Now = home.Due.AddDays(3);
        await home.EnrollAsync(Learner, home.Now);
        await home.EnrollAsync(Minh, home.Now);

        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(whole, Learner)).Status);
        // Without an attempt, whoever joins again after the due time is a new learner.
        await NotFoundAsync(() => home.GetAsync(whole, Minh));
        // Whoever was chosen stays chosen.
        Assert.Equal(AssignmentStatus.Overdue, (await home.GetAsync(chosen, Minh)).Status);
    }

    [Fact]
    public async Task HiddenAnswers_OpenTwoMinutesAfterTheDueTime()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { ShowAnswersAfterDue = true });
        var code = Guid.NewGuid();
        var opens = home.Due.AddMinutes(2);

        var submitted = await home.SubmitAsync(id, Learner, "ABA", code);
        Assert.Equal((2, 66, opens), (submitted.CorrectCount, submitted.ScorePercent, submitted.AnswersOpenAt));
        Assert.Empty(submitted.Results);
        // Someone with attempts left could still submit at this moment.
        home.Clock.Now = opens;
        Assert.Empty((await home.SubmitAsync(id, Learner, "ABA", code)).Results);
        var hidden = await home.ResultAsync(id, Learner);
        Assert.Equal(opens, hidden.ServerNow);
        Assert.Equal((opens, 66, 0, 0), (hidden.AnswersOpenAt, hidden.Attempt.ScorePercent, hidden.Answers.Count, hidden.Passages.Count));

        home.Clock.Now = opens.AddSeconds(1);
        var open = await home.ResultAsync(id, Learner);
        Assert.Null(open.AnswersOpenAt);
        Assert.Equal(opens.AddSeconds(1), open.ServerNow);
        Assert.Equal([true, false, true], open.Answers.Select(a => a.IsCorrect));
        Assert.Equal(("SecretExplanation1", "Passage"), (open.Answers[0].Explanation, open.Passages.Single().Content));
        Assert.Equal(3, (await home.SubmitAsync(id, Learner, "AAA", code)).Results.Count);
        Assert.Null((await home.GetAsync(id, Learner)).AnswersOpenAt);
    }

    [Fact]
    public async Task HiddenAnswers_FollowTheDueTimeOfTheLearner()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { ShowAnswersAfterDue = true });
        await home.SubmitAsync(id, Learner);
        await home.SubmitAsync(id, Minh);
        await home.SetDueAsync(id, Minh, home.Due.AddDays(1));
        home.Clock.Now = home.Due.AddHours(1);

        Assert.Equal(3, (await home.ResultAsync(id, Learner)).Answers.Count);
        Assert.Empty((await home.ResultAsync(id, Minh)).Answers);
    }

    [Fact]
    public async Task Result_IsTheLatestAttempt_WithTheAnswersAtOnce()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        await NotFoundAsync(() => home.ResultAsync(id, Learner));
        Assert.Equal(3, (await home.SubmitAsync(id, Learner, "AAA")).Results.Count);
        home.Clock.Now = home.Clock.Now.AddMinutes(1);
        await home.SubmitAsync(id, Learner, "BBA");

        var result = await home.ResultAsync(id, Learner);

        Assert.Equal((33, "Homework", (Guid?)null, true), (result.Attempt.ScorePercent, result.Attempt.LessonTitle, result.Attempt.LessonId, result.Attempt.IsLatest));
        Assert.Equal(["B", "B", "A"], result.Answers.Select(a => a.GivenAnswer));
    }

    [Theory]
    [InlineData("closed")]
    [InlineData("used up")]
    [InlineData("quiz edited")]
    public async Task TheSameCode_GivesTheFirstResultBack(string since)
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { MaxAttempts = 1 });
        var code = Guid.NewGuid();
        var submittedAt = home.Now;
        await home.SubmitAsync(id, Learner, "AAB", code);
        if (since == "closed")
            home.Clock.Now = home.Due.AddDays(1);
        if (since == "quiz edited")
        {
            await using var db = home.Db();
            db.QuizQuestions.Remove(await db.QuizQuestions.SingleAsync(q => q.Quiz.AssignmentId == id && q.OrderIndex == 1));
            await db.SaveChangesAsync();
        }

        var again = await home.SubmitAsync(id, Learner, "BBB", code);

        Assert.Equal((true, 66, submittedAt), (again.IsRepeat, again.ScorePercent, again.SubmittedAt));
        // What was graded, not what was sent now. A question that is gone cannot be shown.
        Assert.Equal(since == "quiz edited" ? ["A", "B"] : ["A", "A", "B"], again.Results.Select(r => r.GivenAnswer));
        await using var check = home.Db();
        Assert.Equal(1, await check.QuizAttempts.CountAsync());
        Assert.Equal(code, (await home.GetAsync(id, Learner)).Latest!.ClientId);
    }

    [Fact]
    public async Task TheCodeOfSomeoneElse_IsANewAttempt()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        var other = await home.GiveAsync();
        var code = Guid.NewGuid();
        await home.SubmitAsync(id, Learner, "AAA", code);

        var minh = await home.SubmitAsync(id, Minh, "BBB", code);
        Assert.Equal((false, 0), (minh.IsRepeat, minh.ScorePercent));
        // And so is the same code for another assignment.
        Assert.False((await home.SubmitAsync(other, Learner, "BBB", code)).IsRepeat);
        Assert.Null((await home.GetAsync(id, Linh)).Latest);
        Assert.Equal(100, (await home.GetAsync(id, Learner)).Latest!.ScorePercent);
    }

    /// <summary>The in-memory database has no unique indexes: the error that PostgreSQL gives is made here.</summary>
    private static BeforeFirstSave Faster(Func<Task> other) => new(async () =>
    {
        await other();
        throw new DbUpdateException("unique");
    });

    [Fact]
    public async Task AtTheSameMoment_TheLastAttemptIsGivenOnce()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { MaxAttempts = 2 });

        await home.SubmitAsync(id, Learner, "AAA", Guid.NewGuid(), Faster(() => home.SubmitAsync(id, Learner, "BBB", Guid.NewGuid())));
        await using (var db = home.Db())
            Assert.Equal([(1, 0), (2, 3)], (await db.QuizAttempts.OrderBy(a => a.Number).ToListAsync()).Select(a => (a.Number!.Value, a.CorrectCount)));

        await using (var db = home.Db())
        {
            db.QuizAttempts.Remove(await db.QuizAttempts.SingleAsync(a => a.Number == 2));
            await db.SaveChangesAsync();
        }
        await RefusedAsync(ErrorCodes.AttemptsUsedUp, () =>
            home.SubmitAsync(id, Learner, "AAA", Guid.NewGuid(), Faster(() => home.SubmitAsync(id, Learner, "BBB", Guid.NewGuid()))));
    }

    [Fact]
    public async Task AtTheSameMoment_OnlyOneLateAttemptIsTaken()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { AllowLate = true });
        home.Clock.Now = home.Due.AddHours(1);

        await RefusedAsync(ErrorCodes.AssignmentClosed, () =>
            home.SubmitAsync(id, Learner, "AAA", Guid.NewGuid(), Faster(() => home.SubmitAsync(id, Learner, "BBB", Guid.NewGuid()))));
    }

    [Fact]
    public async Task ASlowSave_IsStillJudgedByTheMomentItCame()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        var came = home.Now;

        await home.SubmitAsync(id, Learner, "AAA", Guid.NewGuid(), Faster(async () =>
        {
            await home.SubmitAsync(id, Learner, "BBB", Guid.NewGuid());
            home.Clock.Now = home.Due.AddHours(1);
        }));

        await using var db = home.Db();
        Assert.All(await db.QuizAttempts.ToListAsync(), a => Assert.Equal(came, a.CreatedAt));
        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(id, Learner)).Status);
    }

    [Fact]
    public async Task TheStoredTime_IsTheOneThatWasChecked()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        home.Clock.Now = home.Due.AddMinutes(2);
        await using var db = home.DbAt(home.Clock.Now.AddSeconds(5));

        await home.Student(db, Learner).SubmitAsync(id, await home.AnswersAsync(id, "AAA", Guid.NewGuid()), Ct);

        await using var check = home.Db();
        Assert.Equal(home.Now, (await check.QuizAttempts.SingleAsync()).CreatedAt);
        Assert.Equal(AssignmentStatus.OnTime, (await home.GetAsync(id, Learner)).Status);
    }

    [Fact]
    public async Task AtTheSameMoment_TheSameCodeIsOneAttempt()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { MaxAttempts = 1 });
        var code = Guid.NewGuid();

        var second = await home.SubmitAsync(id, Learner, "AAA", code, Faster(() => home.SubmitAsync(id, Learner, "ABB", code)));

        Assert.Equal((true, 33), (second.IsRepeat, second.ScorePercent));
        await using var db = home.Db();
        Assert.Equal(1, await db.QuizAttempts.CountAsync());
    }

    [Fact]
    public async Task WithdrawnWhileSubmitting_IsNotFound()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();

        await NotFoundAsync(() => home.SubmitAsync(id, Learner, "AAA", Guid.NewGuid(), Faster(async () =>
        {
            await using var db = home.Db();
            db.Quizzes.Remove(await db.Quizzes.Include(q => q.Questions).SingleAsync(q => q.AssignmentId == id));
            db.Assignments.Remove(await db.Assignments.SingleAsync(a => a.Id == id));
            await db.SaveChangesAsync();
        })));
    }

    [Fact]
    public async Task AnEditedQuiz_IsRefusedWithItsOwnCode()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        var old = await home.AnswersAsync(id, "AAA", Guid.NewGuid());
        await using (var edit = home.Db())
        {
            (await edit.QuizQuestions.FirstAsync(q => q.Quiz.AssignmentId == id)).Options = ["X", "Y"];
            await edit.SaveChangesAsync();
        }

        await using var db = home.Db();
        await RefusedAsync(ErrorCodes.QuizChanged, () => home.Student(db, Learner).SubmitAsync(id, old, Ct));
    }

    [Fact]
    public async Task Homework_ChangesNothingInTheCourse_ButTheLastActivity()
    {
        var home = await CreateAsync();
        await using (var db = home.Db())
        {
            var questions = await db.QuizQuestions.Where(q => q.Quiz.LessonId == LessonId).OrderBy(q => q.OrderIndex).ToListAsync();
            db.QuizAttempts.Add(new QuizAttempt
            {
                UserId = Learner, QuizId = questions[0].QuizId, CorrectCount = 1, TotalCount = 3, CreatedAt = home.Now.AddDays(-9),
                Answers = questions.Select((q, i) => new QuizAttemptAnswer { QuestionId = q.Id, Prompt = q.Prompt, WordText = q.WordText, GivenAnswer = "A", IsCorrect = i == 0 }).ToList(),
            });
            await db.SaveChangesAsync();
        }
        async Task<(string Course, DateTime? LastActivity)> ReadAsync()
        {
            await using var db = home.Db();
            var service = new Application.Courses.CourseProgressService(db, FakeCurrentUser.Author);
            var user = new FakeCurrentUser(Learner, UserRole.Learner);
            var learners = await service.GetLearnersAsync(CourseId, Ct);
            var one = await service.GetLearnerAsync(CourseId, Learner, Ct);
            var activity = learners.Learners.Single(l => l.UserId == Learner).LastActivityAt;
            Assert.Equal(activity, one.Learner.LastActivityAt);
            return (System.Text.Json.JsonSerializer.Serialize(new object[]
            {
                learners.Learners.Select(l => l with { LastActivityAt = null }),
                one with { Learner = one.Learner with { LastActivityAt = null } },
                await service.GetWeakWordsAsync(CourseId, Ct),
                await service.GetQuizzesAsync(CourseId, Ct),
                await service.GetQuizAsync(CourseId, LessonId, Ct),
                await new Application.Lessons.LessonService(db, user).GetAsync(LessonId, Ct),
                await db.LessonProgress.CountAsync(),
            }), activity);
        }
        var before = await ReadAsync();
        Assert.Equal(home.Now.AddDays(-9), before.LastActivity);

        var id = await home.GiveAsync();
        await home.SubmitAsync(id, Learner, "AAA");
        await home.SubmitAsync(id, Minh, "BBB");

        var after = await ReadAsync();
        Assert.Equal(before.Course, after.Course);
        Assert.Equal(home.Now, after.LastActivity);
    }
}
