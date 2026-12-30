// LỊCH SỬ THAY ĐỔI
// 2026-12-30: chép và chấm câu trả lời bằng số
// 2026-12-30: thứ tự Id của người được chọn
// 2026-12-29: tạo file, bài tập về nhà phía người dạy

using Llm.Application.Assignments;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Npgsql;
using static Llm.Application.Tests.Assignments.HomeworkClass;

namespace Llm.Application.Tests.Assignments;

public class AssignmentManageServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static async Task BadRequestAsync(string message, Func<Task> action) =>
        Assert.Equal(message, (await Assert.ThrowsAsync<BadRequestException>(action)).Message);

    [Fact]
    public async Task CreatingFromALesson_CopiesItsQuiz_AndGivesItAtOnce()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();

        await using var db = home.Db();
        var quizzes = new QuizManageService(db, FakeCurrentUser.Author);
        var (source, copy) = (await quizzes.GetAsync(LessonId, Ct), await quizzes.GetOfAssignmentAsync(id, Ct));
        Assert.Equal((source.PassPercent, source.TimeLimitMinutes), (copy.PassPercent, copy.TimeLimitMinutes));
        Assert.Equal(source.Passages.Select(p => p with { Id = default }), copy.Passages.Select(p => p with { Id = default }));
        Assert.Equal(
            source.Questions.Select(q => (q.Type, q.Prompt, string.Join("|", q.Options), string.Join("|", q.Answers), q.Explanation, q.WordText, q.PassageId is null)),
            copy.Questions.Select(q => (q.Type, q.Prompt, string.Join("|", q.Options), string.Join("|", q.Answers), q.Explanation, q.WordText, q.PassageId is null)));
        Assert.Empty(source.Questions.Select(q => q.Id).Intersect(copy.Questions.Select(q => q.Id)));
        Assert.Equal(copy.Passages[0].Id, copy.Questions[0].PassageId);
        var assignment = await home.Teacher(db).GetAsync(id, Ct);
        Assert.Equal((home.Now, 3, 0), (assignment.AssignedAt, assignment.QuestionCount, assignment.LearnersWithAttempts));
    }

    [Fact]
    public async Task NumberAnswers_AreCopiedAndGraded()
    {
        var home = await CreateAsync();
        var quiz = new UpsertQuizRequest(
            Enumerable.Range(1, 3).Select(i => new UpsertQuizQuestionRequest(
                null, QuizQuestionType.NumberAnswer, $"Prompt {i}", null, null, [$"{i}/2"], null)).ToList(),
            50, 1, [], 15);
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(LessonId, quiz, Ct);
        var id = await home.GiveAsync();

        Assert.All((await home.QuizAsync(id, Learner)).Questions, q => Assert.Equal(QuizQuestionType.NumberAnswer, q.Type));
        // 1/2, 2/2, 3/2: only the second is a whole number.
        Assert.Equal(1, (await home.SubmitAsync(id, Learner, "111")).CorrectCount);
        await using var check = home.Db();
        Assert.Equal(["1/2", "2/2", "3/2"],
            (await new QuizManageService(check, FakeCurrentUser.Author).GetOfAssignmentAsync(id, Ct)).Questions.Select(q => q.Answers.Single()));
    }

    [Fact]
    public async Task EditingOrDeletingTheLesson_LeavesTheHomeworkAlone()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        await home.SubmitAsync(id, Learner);
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(LessonId, QuizInput("Other", 1), Ct);
        Assert.Equal("LessonPrompt 1", (await home.QuizAsync(id, Minh)).Questions[0].Prompt);
        await using (var db = home.Db())
            await BeforeFirstSave.DeleteLessonAsync(db, LessonId, false);

        Assert.Equal(3, (await home.QuizAsync(id, Minh)).Questions.Count);
        Assert.Equal(1, (await home.ResultsAsync(id)).SubmittedLearners);
    }

    [Fact]
    public async Task TheSourceMustBeAQuizOfThisCourse()
    {
        var home = await CreateAsync();
        var otherLesson = Guid.Parse("40000000-0000-0000-0000-000000000006");
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Admin).SaveAsync(otherLesson, QuizInput("Python"), Ct);

        await Assert.ThrowsAsync<NotFoundException>(() => home.GiveAsync(f => f with { SourceLessonId = otherLesson }));
        await Assert.ThrowsAsync<NotFoundException>(() => home.GiveAsync(f => f with { SourceLessonId = SeedIds.CppLesson2 }));
        await using var check = home.Db();
        Assert.Equal(0, await check.Assignments.CountAsync());
    }

    [Fact]
    public async Task ADraft_NeedsQuestions_BeforeItIsGiven()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { SourceLessonId = null });
        await using var db = home.Db();
        var (teacher, quizzes) = (home.Teacher(db), new QuizManageService(db, FakeCurrentUser.Author));

        await Assert.ThrowsAsync<NotFoundException>(() => quizzes.GetOfAssignmentAsync(id, Ct));
        await BadRequestAsync(ErrorMessages.AssignmentQuizNotFound, () => teacher.AssignAsync(id, Ct));
        var results = await home.ResultsAsync(id);
        Assert.Equal((0, 0, 0), (results.LearnerCount, results.JoinedAfterDue.Count, results.Questions.Count));
        Assert.Equal((0, 0, (DateTime?)null), ((await home.ItemAsync(id)).LearnerCount, (await home.ItemAsync(id)).QuestionCount, (await home.ItemAsync(id)).AssignedAt));

        Assert.Equal(1, (await quizzes.SaveOfAssignmentAsync(id, QuizInput("Own"), Ct)).Version);
        await Assert.ThrowsAsync<ConflictException>(() => quizzes.SaveOfAssignmentAsync(id, QuizInput("Own"), Ct));
        var given = await teacher.AssignAsync(id, Ct);
        Assert.Equal((home.Now, 2), (given.AssignedAt, given.Version));

        // Again changes nothing, also after the due time.
        home.Clock.Now = home.Due.AddDays(1);
        Assert.Equal((given.AssignedAt, given.Version), ((await teacher.AssignAsync(id, Ct)).AssignedAt, (await teacher.AssignAsync(id, Ct)).Version));
        Assert.Equal(3, (await home.ItemAsync(id)).LearnerCount);
    }

    [Fact]
    public async Task ADraft_WhoseDueTimeHasPassed_OrWithoutLearners_IsNotGiven()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { SourceLessonId = null, IsForWholeClass = false, LearnerIds = [Minh] });
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Author).SaveOfAssignmentAsync(id, QuizInput("Own"), Ct);
        await home.LeaveAsync(Minh);

        await using (var db = home.Db())
            await BadRequestAsync(ErrorMessages.AssignmentNeedsLearner, () => home.Teacher(db).AssignAsync(id, Ct));
        home.Clock.Now = home.Due;
        await using (var db = home.Db())
            await BadRequestAsync(ErrorMessages.AssignmentDueInPast, () => home.Teacher(db).AssignAsync(id, Ct));
    }

    [Fact]
    public async Task AssigningTwiceAtTheSameMoment_WorksForBoth()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { SourceLessonId = null });
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Author).SaveOfAssignmentAsync(id, QuizInput("Own"), Ct);

        await using var slow = home.Db(new BeforeFirstSave(async () =>
        {
            await using var other = home.Db();
            await home.Teacher(other).AssignAsync(id, Ct);
        }));
        Assert.Equal((home.Now, 2), ((await home.Teacher(slow).AssignAsync(id, Ct)) is var a ? (a.AssignedAt, a.Version) : default));
    }

    [Fact]
    public async Task ANewDueTime_LiesAhead_ButAnOldOneMayStay()
    {
        var home = await CreateAsync();
        await BadRequestAsync(ErrorMessages.AssignmentDueInPast, () => home.GiveAsync(f => f with { DueAt = home.Now }));
        await BadRequestAsync(
            string.Format(ErrorMessages.AssignmentDueTooFarFormat, 366), () => home.GiveAsync(f => f with { DueAt = home.Now.AddDays(366).AddSeconds(1) }));
        var id = await home.GiveAsync();
        home.Clock.Now = home.Due.AddDays(1);

        Assert.Equal("New", (await home.EditAsync(id, f => f with { Title = "New" })).Title);
        await BadRequestAsync(ErrorMessages.AssignmentDueInPast, () => home.EditAsync(id, f => f with { DueAt = home.Due.AddHours(1) }));
        await BadRequestAsync(ErrorMessages.AssignmentDueInPast, () => home.SetDueAsync(id, Learner, home.Now));
        Assert.Equal(home.Now.AddDays(1), (await home.EditAsync(id, f => f with { DueAt = home.Now.AddDays(1) })).DueAt);
        Assert.Equal(AssignmentStatus.Waiting, (await home.GetAsync(id, Learner)).Status);
    }

    [Fact]
    public async Task Editing_ReplacesEverything_AndChecksTheVersion()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();

        var edited = await home.EditAsync(id, f => f with
        {
            Title = "  Title ", Note = "  ", MaxAttempts = 2, AllowLate = true, ShowAnswersAfterDue = true, IsForWholeClass = false, LearnerIds = [Minh, Linh],
        });

        Assert.Equal(("Title", (string?)null, 2, true, true, false, 2), (edited.Title, edited.Note, edited.MaxAttempts, edited.AllowLate, edited.ShowAnswersAfterDue, edited.IsForWholeClass, edited.Version));
        Assert.Equal(new[] { Minh, Linh }.Order(), edited.LearnerIds.Order());
        await Assert.ThrowsAsync<ConflictException>(() => home.EditAsync(id, f => f with { Version = 1 }));
        await Assert.ThrowsAsync<ConflictException>(() => home.EditAsync(id, f => f with { Version = null }));
        await using var db = home.Db();
        var teacher = home.Teacher(db);
        await Assert.ThrowsAsync<NotFoundException>(() => teacher.UpdateAsync(Guid.NewGuid(), home.Form(), Ct));
    }

    [Fact]
    public async Task ChosenLearners_MustBeInTheClass()
    {
        var home = await CreateAsync();
        await home.EnrollAsync(SeedIds.Author, home.Now);
        foreach (var stranger in new[] { SeedIds.Author2, SeedIds.Author })
            await BadRequestAsync(ErrorMessages.AssignmentLearnerUnknown, () => home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Minh, stranger] }));
    }

    [Fact]
    public async Task ChosenLearners_GetIdsInAFixedOrder()
    {
        var home = await CreateAsync();
        // EF inserts in Id order: two requests that insert the same people in another order could wait for each other.
        foreach (var chosen in new[] { new[] { Linh, Minh, Learner }, [Learner, Linh, Minh] })
        {
            var id = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = chosen });
            await using var db = home.Db();
            var rows = (await db.AssignmentLearners.Where(l => l.AssignmentId == id).ToListAsync()).OrderBy(l => l.Id).ToList();
            Assert.Equal(chosen.Order(), rows.Select(l => l.UserId));
            Assert.All(rows, row => Assert.Equal(7, row.Id.Version));
        }
    }

    [Fact]
    public async Task TakingSomeoneOffTheList_HidesTheirAttempt_AndPuttingThemBackShowsIt()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Learner, Minh] });
        await home.SubmitAsync(id, Learner, "BBB");
        await home.SubmitAsync(id, Minh, "AAA");

        await home.EditAsync(id, f => f with { LearnerIds = [Minh] });
        await Assert.ThrowsAsync<NotFoundException>(() => home.GetAsync(id, Learner));
        var item = await home.ItemAsync(id);
        Assert.Equal((1, 1, 100, 2), (item.LearnerCount, item.SubmittedLearners, item.AverageScorePercent, item.LearnersWithAttempts));
        var results = await home.ResultsAsync(id);
        Assert.Equal([1, 1, 1], results.Questions.Select(q => q.AnsweredLearners));
        Assert.Empty(results.JoinedAfterDue);

        await home.EditAsync(id, f => f with { LearnerIds = [Minh, Learner] });
        Assert.Equal(1, (await home.GetAsync(id, Learner)).AttemptCount);
        Assert.Equal(50, (await home.ItemAsync(id)).AverageScorePercent);
    }

    [Fact]
    public async Task EditingTheList_KeepsThoseWhoLeft_AndOwnDueTimes()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Learner, Minh] });
        await home.SetDueAsync(id, Learner, home.Due.AddDays(2));
        await home.LeaveAsync(Minh);
        Assert.Equal([Learner], (await home.EditAsync(id)).LearnerIds);

        await home.EditAsync(id, f => f with { IsForWholeClass = true });
        Assert.Equal(home.Due.AddDays(2), (await home.GetAsync(id, Learner)).DueAt);
        await home.EditAsync(id, f => f with { IsForWholeClass = false, LearnerIds = [Learner, Linh] });

        Assert.Equal(home.Due.AddDays(2), (await home.GetAsync(id, Learner)).DueAt);
        await home.EnrollAsync(Minh, home.Now);
        Assert.Equal(AssignmentStatus.Waiting, (await home.GetAsync(id, Minh)).Status);
    }

    [Fact]
    public async Task OwnDueTime_IsForLearnersOfTheAssignment_AndCanBeTakenBack()
    {
        var home = await CreateAsync();
        var whole = await home.GiveAsync();
        var chosen = await home.GiveAsync(f => f with { IsForWholeClass = false, LearnerIds = [Minh] });
        await Assert.ThrowsAsync<NotFoundException>(() => home.SetDueAsync(chosen, Learner, home.Due.AddDays(1)));
        await Assert.ThrowsAsync<NotFoundException>(() => home.SetDueAsync(whole, SeedIds.Author2, home.Due.AddDays(1)));
        await Assert.ThrowsAsync<NotFoundException>(() => home.SetDueAsync(whole, SeedIds.Author, home.Due.AddDays(1)));

        await home.SetDueAsync(whole, Learner, home.Due.AddDays(1));
        await home.SetDueAsync(whole, Learner, home.Due.AddDays(2));
        var shown = (await home.ResultsAsync(whole)).Learners;
        Assert.Equal((home.Due.AddDays(2), true), (shown.Single(l => l.UserId == Learner).DueAt, shown.Single(l => l.UserId == Learner).HasOwnDueAt));
        Assert.Equal((home.Due, false), (shown.Single(l => l.UserId == Minh).DueAt, shown.Single(l => l.UserId == Minh).HasOwnDueAt));

        await home.SetDueAsync(whole, Learner, null);
        await home.SetDueAsync(whole, Learner, null);
        await home.SetDueAsync(whole, Linh, null);
        Assert.Equal(home.Due, (await home.GetAsync(whole, Learner)).DueAt);
        // A form that was open meanwhile can still be saved.
        await using var db = home.Db();
        Assert.Equal(1, (await home.Teacher(db).GetAsync(whole, Ct)).Version);
    }

    [Fact]
    public async Task OwnDueTime_SetTwiceAtTheSameMoment_KeepsOne()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        AppDbContext db = null!;
        db = home.Db(new BeforeFirstSave(async () =>
        {
            await home.SetDueAsync(id, Learner, home.Due.AddDays(1));
            throw new DbUpdateException(
                "save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.UniqueViolation),
                db.ChangeTracker.Entries<AssignmentLearner>().ToList<EntityEntry>());
        }));

        await using (db)
            await home.Teacher(db).SetDueAsync(id, Learner, home.Due.AddDays(2), Ct);
        Assert.Equal(home.Due.AddDays(2), (await home.GetAsync(id, Learner)).DueAt);
        await using var check = home.Db();
        Assert.Equal(1, await check.AssignmentLearners.CountAsync());
    }

    [Fact]
    public async Task Results_ListOverdueFirst_WithTheLatestScores()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync(f => f with { AllowLate = true });
        await home.SubmitAsync(id, Learner, "AAA");
        home.Clock.Now = home.Now.AddMinutes(1);
        await home.SubmitAsync(id, Learner, "AAB");
        await home.EnrollAsync(SeedIds.Author2, home.Now);
        await home.SetDueAsync(id, SeedIds.Author2, home.Due.AddDays(9));
        home.Clock.Now = home.Due.AddDays(1);
        await home.SubmitAsync(id, Linh, "ABB");

        var results = await home.ResultsAsync(id);

        Assert.Equal([Minh, SeedIds.Author2, Linh, Learner], results.Learners.Select(l => l.UserId));
        Assert.Equal([AssignmentStatus.Overdue, AssignmentStatus.Waiting, AssignmentStatus.Late, AssignmentStatus.OnTime], results.Learners.Select(l => l.Status));
        Assert.Equal((4, 2, 1, 1, 1), (results.LearnerCount, results.SubmittedLearners, results.LateLearners, results.OverdueLearners, results.PassedLearners));
        // 2/3 and 1/3 of the latest attempts: 50, not 49.
        Assert.Equal((50, 66, 33), (results.AverageScorePercent, results.HighestScorePercent, results.LowestScorePercent));
        Assert.Equal((2, 66), (results.Learners[3].AttemptCount, results.Learners[3].ScorePercent));
        Assert.Null(results.Learners[0].ScorePercent);
        Assert.Equal([0, 1, 2], results.Questions.Select(q => q.WrongLearners));
        Assert.Equal("Passage", results.Passages.Single().Content);

        await using var db = home.Db();
        var attempt = await new CourseProgressService(db, FakeCurrentUser.Author)
            .GetAttemptAsync(CourseId, Learner, results.Learners[3].LatestAttemptId!.Value, Ct);
        Assert.Equal(("Homework", (Guid?)null, true), (attempt.Attempt.LessonTitle, attempt.Attempt.LessonId, attempt.Attempt.IsLatest));
        Assert.Equal(["A", "A", "B"], attempt.Answers.Select(a => a.GivenAnswer));
    }

    [Fact]
    public async Task OnlyTheOwnerAndAdmins_MayManage()
    {
        var home = await CreateAsync();
        var id = await home.GiveAsync();
        foreach (var user in new[] { FakeCurrentUser.Author2, FakeCurrentUser.Learner })
        {
            await using var db = home.Db();
            var teacher = home.Teacher(db, user);
            var quizzes = new QuizManageService(db, user);
            foreach (var action in new Func<Task>[]
            {
                () => teacher.ListAsync(CourseId, Ct), () => teacher.CreateAsync(CourseId, home.Form(), Ct), () => teacher.GetAsync(id, Ct),
                () => teacher.UpdateAsync(id, home.Form(), Ct), () => teacher.AssignAsync(id, Ct), () => teacher.DeleteAsync(id, Ct),
                () => teacher.SetDueAsync(id, Learner, home.Due, Ct), () => teacher.GetResultsAsync(id, Ct),
                () => quizzes.GetOfAssignmentAsync(id, Ct), () => quizzes.SaveOfAssignmentAsync(id, QuizInput("X", 1), Ct),
            })
                await Assert.ThrowsAsync<ForbiddenException>(action);
        }
        await using var admin = home.Db();
        await home.Teacher(admin, FakeCurrentUser.Admin).DeleteAsync(id, Ct);
        Assert.Equal(0, await admin.Assignments.CountAsync());
        await Assert.ThrowsAsync<NotFoundException>(() => home.Teacher(admin).DeleteAsync(id, Ct));
    }

    [Theory]
    [InlineData("title")]
    [InlineData("note")]
    [InlineData("due")]
    [InlineData("attempts")]
    [InlineData("learners")]
    [InlineData(null)]
    public async Task Validator_ChecksTheForm(string? wrong)
    {
        var home = await CreateAsync();
        var form = home.Form();
        form = wrong switch
        {
            "title" => form with { Title = " " },
            "note" => form with { Note = new string('x', 501) },
            "due" => form with { DueAt = null },
            "attempts" => form with { MaxAttempts = 0 },
            "learners" => form with { IsForWholeClass = false },
            _ => form with { Note = new string('x', 500), MaxAttempts = 20 },
        };

        Assert.Equal(wrong is null, new Application.Assignments.Validators.UpsertAssignmentRequestValidator().Validate(form).IsValid);
    }
}
