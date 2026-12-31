// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, sổ câu sai: câu nào vào sổ, ai được xem, làm lại

using System.Text.Json;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Lessons;
using Llm.Application.Mistakes;
using Llm.Application.Mistakes.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.Assignments;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using static Llm.Application.Tests.Assignments.HomeworkClass;

namespace Llm.Application.Tests.Mistakes;

/// <summary>The lesson quiz of HomeworkClass has three questions; "A" is right, and the first two share a passage.</summary>
public class MistakeServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static MistakeService Service(HomeworkClass home, AppDbContext db, Guid userId, UserRole role = UserRole.Learner) =>
        new(db, new FakeCurrentUser(userId, role), home.Clock);

    private static async Task<MistakesResponse> BookAsync(HomeworkClass home, Guid? userId = null, UserRole role = UserRole.Learner)
    {
        await using var db = home.Db();
        return await Service(home, db, userId ?? Learner, role).GetAsync(Ct);
    }

    private static async Task<MistakesResponse> PracticeAsync(HomeworkClass home, Guid? courseId = null)
    {
        await using var db = home.Db();
        return await Service(home, db, Learner).GetPracticeAsync(courseId, Ct);
    }

    private static async Task<MistakeSummaryResponse> SummaryAsync(HomeworkClass home)
    {
        await using var db = home.Db();
        return await Service(home, db, Learner).GetSummaryAsync(Ct);
    }

    private static async Task<CheckMistakeResponse> CheckAsync(
        HomeworkClass home, MistakeItem item, string answer = "A", Guid? id = null, Guid? userId = null, params IInterceptor[] interceptors)
    {
        await using var db = home.Db(interceptors);
        return await Service(home, db, userId ?? Learner)
            .CheckAsync(item.QuestionId, new CheckMistakeRequest(id ?? Guid.NewGuid(), answer, item.Revision), Ct);
    }

    /// <summary>
    /// Submits the quiz of the lesson, one letter for each question; a space leaves it out. Then a moment passes: which of
    /// two answers at the same time was first is not defined.
    /// </summary>
    private static async Task SubmitLessonAsync(HomeworkClass home, string answers, Guid? userId = null, UserRole role = UserRole.Learner)
    {
        await using var db = home.Db();
        var ids = await QuestionIdsAsync(home);
        await new QuizService(db, new LessonService(db, new FakeCurrentUser(userId ?? Learner, role)), home.Clock).SubmitAsync(
            LessonId, new SubmitQuizRequest(ids.Zip(answers, (id, a) => new SubmitQuizAnswer(id, a.ToString().Trim())).ToList()), Ct);
        home.Clock.Now += TimeSpan.FromMilliseconds(1);
    }

    private static async Task<List<Guid>> QuestionIdsAsync(HomeworkClass home, Guid? assignmentId = null)
    {
        await using var db = home.Db();
        return await db.QuizQuestions
            .Where(q => assignmentId == null ? q.Quiz.LessonId == LessonId : q.Quiz.AssignmentId == assignmentId)
            .OrderBy(q => q.OrderIndex).Select(q => q.Id).ToListAsync();
    }

    private static async Task ChangeQuestionAsync(HomeworkClass home, Guid id, Action<QuizQuestion> change)
    {
        await using var db = home.Db();
        change(await db.QuizQuestions.SingleAsync(q => q.Id == id));
        await db.SaveChangesAsync();
    }

    private static async Task ChangeCourseAsync(HomeworkClass home, Action<Course> change)
    {
        await using var db = home.Db();
        change(await db.Courses.SingleAsync(c => c.Id == CourseId));
        await db.SaveChangesAsync();
    }

    private static string[] Prompts(MistakesResponse book) => book.Items.Select(i => i.Prompt).Order().ToArray();

    [Fact]
    public async Task Wrong_and_blank_answers_are_in_the_book_with_what_was_answered()
    {
        var home = await CreateAsync();
        var submittedAt = home.Now;
        await SubmitLessonAsync(home, "AB ");
        var book = await BookAsync(home);

        Assert.Equal((2, 2, 0, home.Now), (book.Total, book.DueCount, book.RememberedCount, book.ServerNow));
        Assert.Equal(["LessonPrompt 2", "LessonPrompt 3"], book.Items.Select(i => i.Prompt));
        var item = book.Items[0];
        Assert.Equal((CourseId, LessonId, (Guid?)null), (item.CourseId, item.LessonId!.Value, item.AssignmentId));
        Assert.Equal(("B", submittedAt, 0, (DateTime?)null), (item.GivenAnswer, item.WrongAt, item.RightCount, item.RetryAt));
        Assert.Equal(["A"], item.CorrectAnswers);
        Assert.Equal(("SecretExplanation2", "SecretWord2"), (item.Explanation, item.WordText));
        Assert.Equal("Passage", Assert.Single(book.Passages, p => p.Id == item.PassageId).Content);
        Assert.Equal(("", null), (book.Items[1].GivenAnswer, book.Items[1].PassageId));
        var course = Assert.Single(book.Courses);
        Assert.Equal((CourseId, 2, 2), (course.Id, course.Total, course.DueCount));
    }

    [Fact]
    public async Task Leaves_after_two_right_answers_eight_hours_apart()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BAA");
        var item = Assert.Single((await BookAsync(home)).Items);

        var first = await CheckAsync(home, item);
        Assert.Equal((true, "A", 1, home.Now.AddHours(8), false), (first.IsCorrect, first.GivenAnswer, first.RightCount, first.RetryAt!.Value, first.HasLeft));
        Assert.Equal(["A"], first.CorrectAnswers);
        Assert.Equal("SecretExplanation1", first.Explanation);
        Assert.Equal((1, 0, home.Now.AddHours(8)), await SummaryAsync(home) is var s ? (s.Total, s.DueCount, s.NextDueAt!.Value) : default);
        Assert.Empty((await PracticeAsync(home)).Items);

        // Too soon: stored, but it neither counts nor moves the time.
        home.Clock.Now += new TimeSpan(7, 59, 0);
        var early = await CheckAsync(home, item);
        Assert.Equal((1, first.RetryAt, false), (early.RightCount, early.RetryAt, early.HasLeft));

        home.Clock.Now += TimeSpan.FromMinutes(1);
        Assert.Equal((1, 1, (DateTime?)null), await SummaryAsync(home) is var d ? (d.Total, d.DueCount, d.NextDueAt) : default);
        Assert.Equal(1, Assert.Single((await PracticeAsync(home)).Items).RightCount);
        Assert.True((await CheckAsync(home, item)).HasLeft);
        var book = await BookAsync(home);
        Assert.Equal((0, 0, 1), (book.Total, book.DueCount, book.RememberedCount));
        await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, item));
    }

    [Fact]
    public async Task A_wrong_answer_while_practising_starts_all_over()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BAA");
        var item = Assert.Single((await BookAsync(home)).Items);
        await CheckAsync(home, item);
        home.Clock.Now += TimeSpan.FromHours(9);
        var wrong = await CheckAsync(home, item, "C");
        Assert.Equal((false, 0, (DateTime?)null, false), (wrong.IsCorrect, wrong.RightCount, wrong.RetryAt, wrong.HasLeft));
        Assert.Equal(("C", home.Now), Assert.Single((await BookAsync(home)).Items) is var i ? (i.GivenAnswer, i.WrongAt) : default);
    }

    [Fact]
    public async Task Right_answers_in_quizzes_and_homework_count_too()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBB");
        var homework = await home.GiveAsync();
        await home.SubmitAsync(homework, Learner, "AAB");
        // One line for a question that is in two places; the latest wrong answer tells which one.
        var book = await BookAsync(home);
        Assert.Equal(3, book.Total);
        Assert.Equal([LessonId, LessonId, null], book.Items.OrderBy(i => i.Prompt).Select(i => i.LessonId));
        Assert.Equal((homework, "Homework"), book.Items.Single(i => i.Prompt == "LessonPrompt 3") is var h ? (h.AssignmentId!.Value, h.SourceTitle) : default);

        home.Clock.Now += TimeSpan.FromHours(8);
        await SubmitLessonAsync(home, "ABA");
        book = await BookAsync(home);
        Assert.Equal((2, 1), (book.Total, book.RememberedCount));
        Assert.Equal([0, 1], book.Items.OrderBy(i => i.Prompt).Select(i => i.RightCount));
    }

    [Fact]
    public async Task Copies_that_differ_are_two_questions()
    {
        foreach (var change in new Action<QuizQuestion>[]
        {
            q => q.Options = ["A", "B", "D"], q => q.Answers = ["A", "C"], q => q.AudioText = "Audio", q => q.PassageId = null, q => q.Prompt = "Other",
        })
        {
            var home = await CreateAsync();
            var homework = await home.GiveAsync();
            var copy = (await QuestionIdsAsync(home, homework))[0];
            await ChangeQuestionAsync(home, copy, change);
            await SubmitLessonAsync(home, "BAA");
            await home.SubmitAsync(homework, Learner, "BAA");
            Assert.Equal(2, (await BookAsync(home)).Total);
        }
    }

    [Fact]
    public async Task Homework_that_hides_its_answers_tells_nothing()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBA");
        var homework = await home.GiveAsync(f => f with { ShowAnswersAfterDue = true });
        await home.SetDueAsync(homework, Learner, home.Due.AddDays(1));
        home.Clock.Now += TimeSpan.FromHours(1);
        var before = JsonSerializer.Serialize(await BookAsync(home) with { ServerNow = default });
        // Right, wrong and wrong: a question that waits, one with a later wrong answer, and a new one would all tell.
        await home.SubmitAsync(homework, Learner, "ABB");
        var ids = await QuestionIdsAsync(home, homework);

        // Two minutes after the due time of this learner, not of the class.
        foreach (var hidden in new[] { home.Now, home.Due.AddHours(1), home.Due.AddDays(1), home.Due.AddDays(1).AddMinutes(2) })
        {
            home.Clock.Now = hidden;
            var book = await BookAsync(home);
            Assert.Equal(before, JsonSerializer.Serialize(book with { ServerNow = default }));
            foreach (var id in ids)
                await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, book.Items[0] with { QuestionId = id }));
        }

        home.Clock.Now = home.Due.AddDays(1).AddMinutes(2).AddTicks(1);
        var open = await BookAsync(home);
        Assert.Equal([1, 0, 0], open.Items.OrderBy(i => i.Prompt).Select(i => i.RightCount));
        Assert.Equal([(Guid?)null, homework, homework], open.Items.OrderBy(i => i.Prompt).Select(i => i.AssignmentId));

        // Extended afterwards: hidden again.
        await home.SetDueAsync(homework, Learner, home.Now.AddDays(1));
        Assert.Equal(before, JsonSerializer.Serialize(await BookAsync(home) with { ServerNow = default }));
    }

    [Fact]
    public async Task Only_shows_courses_the_learner_can_open()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BAA");
        var homework = await home.GiveAsync();
        await home.SubmitAsync(homework, Learner, "ABA");
        var items = (await BookAsync(home)).Items;
        Assert.Equal(2, items.Count);

        async Task ExpectAsync(int count)
        {
            var book = await BookAsync(home);
            Assert.Equal(count, book.Total);
            foreach (var gone in items.ExceptBy(book.Items.Select(i => i.QuestionId), i => i.QuestionId))
                await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, gone));
        }

        await ChangeCourseAsync(home, c => c.Status = CourseStatus.Draft);
        await ExpectAsync(0);
        await ChangeCourseAsync(home, c => { c.Status = CourseStatus.Published; c.Visibility = CourseVisibility.Private; });
        await ExpectAsync(2);
        await home.LeaveAsync(Learner);
        await ExpectAsync(0);
        await home.EnrollAsync(Learner, home.Now);
        await ExpectAsync(2);
        // The homework is not for this learner any more.
        await home.EditAsync(homework, f => f with { IsForWholeClass = false, LearnerIds = [Minh] });
        await ExpectAsync(1);
        // A lesson that is locked again keeps its questions, like the review cards.
        await ChangeCourseAsync(home, c => c.SequentialLock = true);
        await ExpectAsync(1);
        await ChangeCourseAsync(home, c => c.OwnerId = Learner);
        await ExpectAsync(0);
    }

    [Fact]
    public async Task Has_no_exception_for_authors_and_admins()
    {
        var home = await CreateAsync();
        // The owner tries their own quiz, and an Admin a course they are not in.
        await SubmitLessonAsync(home, "BBB", SeedIds.Author, UserRole.Author);
        await SubmitLessonAsync(home, "BBB", SeedIds.Admin, UserRole.Admin);
        Assert.Equal(0, (await BookAsync(home, SeedIds.Author, UserRole.Author)).Total);
        Assert.Equal(0, (await BookAsync(home, SeedIds.Admin, UserRole.Admin)).Total);
        await home.EnrollAsync(SeedIds.Admin, home.Now);
        Assert.Equal(3, (await BookAsync(home, SeedIds.Admin, UserRole.Admin)).Total);

        await using var db = home.Db();
        await Assert.ThrowsAsync<UnauthorizedException>(() => new MistakeService(db, FakeCurrentUser.Guest, home.Clock).GetAsync(Ct));
    }

    [Fact]
    public async Task Answers_to_another_prompt_do_not_count()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBA");
        var items = (await BookAsync(home)).Items;
        await CheckAsync(home, items[0]);
        await ChangeQuestionAsync(home, items[0].QuestionId, q => q.Prompt = "New prompt");
        Assert.Equal(["LessonPrompt 2"], Prompts(await BookAsync(home)));
        await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, items[0]));

        // Wrong at the new prompt: the right answer to the old one is not a first right one.
        await SubmitLessonAsync(home, "BAA");
        home.Clock.Now += TimeSpan.FromHours(9);
        var item = (await BookAsync(home)).Items.Single(i => i.Prompt == "New prompt");
        Assert.Equal((0, 1), (item.RightCount, (await CheckAsync(home, item)).RightCount));
    }

    [Fact]
    public async Task Corrected_answers_change_what_was_wrong_but_not_what_was_right()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBA");
        home.Clock.Now += TimeSpan.FromHours(1);
        var secondAt = home.Now;
        await SubmitLessonAsync(home, "CBA");
        var ids = await QuestionIdsAsync(home);
        foreach (var id in ids)
            await ChangeQuestionAsync(home, id, q => q.Answers = ["C"]);

        var book = await BookAsync(home);
        Assert.Equal(["LessonPrompt 1", "LessonPrompt 2"], Prompts(book));
        // C was wrong and is right now: one right answer, at the time it was given.
        var first = book.Items.Single(i => i.QuestionId == ids[0]);
        Assert.Equal((1, secondAt.AddHours(8), "B"), (first.RightCount, first.RetryAt!.Value, first.GivenAnswer));

        // Nothing is wrong any more: gone, and not something that was remembered.
        await ChangeQuestionAsync(home, ids[1], q => q.Answers = ["B"]);
        book = await BookAsync(home);
        Assert.Equal((1, 0), (book.Total, book.RememberedCount));
    }

    [Fact]
    public async Task Deleted_questions_and_quizzes_are_gone()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBB");
        var items = (await BookAsync(home)).Items;
        await using (var db = home.Db())
        {
            db.QuizQuestions.Remove(await db.QuizQuestions.SingleAsync(q => q.Id == items[0].QuestionId));
            await db.SaveChangesAsync();
        }
        Assert.Equal(2, (await BookAsync(home)).Total);
        await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, items[0]));
        await using (var db = home.Db())
            await new QuizManageService(db, FakeCurrentUser.Author).DeleteAsync(LessonId, Ct);
        Assert.Equal(0, (await BookAsync(home)).Total);
    }

    [Fact]
    public async Task The_same_id_is_one_answer()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BAA");
        var item = Assert.Single((await BookAsync(home)).Items);
        await CheckAsync(home, item);
        home.Clock.Now += TimeSpan.FromHours(8);
        var id = Guid.NewGuid();
        Assert.True((await CheckAsync(home, item, "A", id)).HasLeft);

        // Also after the question has left the book, and whatever comes with it.
        var again = await CheckAsync(home, item with { Revision = "old" }, "B", id);
        Assert.Equal((true, "A", true), (again.IsCorrect, again.GivenAnswer, again.HasLeft));
        await using var db = home.Db();
        Assert.Equal(2, await db.MistakeAnswers.CountAsync());
    }

    [Fact]
    public async Task An_id_of_someone_else_or_of_another_question_tells_nothing()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBA");
        await SubmitLessonAsync(home, "BBA", Minh);
        var items = (await BookAsync(home)).Items;
        var id = Guid.NewGuid();
        await CheckAsync(home, items[0], "A", id);
        var messages = new[]
        {
            await Assert.ThrowsAsync<BadRequestException>(() => CheckAsync(home, items[0], "A", id, Minh)),
            await Assert.ThrowsAsync<BadRequestException>(() => CheckAsync(home, items[1], "A", id)),
        }.Select(e => e.Message);
        Assert.All(messages, m => Assert.Equal(ErrorMessages.MistakeAnswerIdInvalid, m));
        await using var db = home.Db();
        Assert.Equal(1, await db.MistakeAnswers.CountAsync());
    }

    [Fact]
    public async Task Refuses_an_answer_to_a_question_that_was_edited()
    {
        foreach (var change in new Action<QuizQuestion>[] { q => q.Options = ["A", "B", "C", "D"], q => q.Answers = ["C"], q => q.AudioText = "New" })
        {
            var home = await CreateAsync();
            await SubmitLessonAsync(home, "BAA");
            var item = Assert.Single((await BookAsync(home)).Items);
            await ChangeQuestionAsync(home, item.QuestionId, change);
            var error = await Assert.ThrowsAsync<ConflictException>(() => CheckAsync(home, item));
            Assert.Equal(ErrorCodes.QuizChanged, error.Code);
            await CheckAsync(home, Assert.Single((await BookAsync(home)).Items));
        }

        // What does not change the question does not get in the way; an answer that is no option does.
        var other = await CreateAsync();
        await SubmitLessonAsync(other, "BAA");
        var same = Assert.Single((await BookAsync(other)).Items);
        await ChangeQuestionAsync(other, same.QuestionId, q => q.Explanation = "New");
        await Assert.ThrowsAsync<ConflictException>(() => CheckAsync(other, same, "Z"));
        Assert.Equal("New", (await CheckAsync(other, same)).Explanation);
    }

    [Fact]
    public async Task Reads_again_when_saving_fails()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBB");
        var items = (await BookAsync(home)).Items;

        // The same Id was stored in between: its result, not a second answer.
        var id = Guid.NewGuid();
        var result = await CheckAsync(home, items[0], "A", id, null, new BeforeFirstSave(async () =>
        {
            await CheckAsync(home, items[0], "B", id);
            throw new DbUpdateException("duplicate key");
        }));
        Assert.Equal((false, "B"), (result.IsCorrect, result.GivenAnswer));

        // The author has just deleted the question.
        await Assert.ThrowsAsync<NotFoundException>(() => CheckAsync(home, items[1], "A", null, null, new BeforeFirstSave(async () =>
        {
            await using var db = home.Db();
            db.QuizQuestions.Remove(await db.QuizQuestions.SingleAsync(q => q.Id == items[1].QuestionId));
            await db.SaveChangesAsync();
            throw new DbUpdateException("foreign key");
        })));

        // Any other error once more, then it is reported.
        await Assert.ThrowsAsync<DbUpdateException>(() => CheckAsync(home, items[2], "A", null, null, new FailingSave()));
        await using var read = home.Db();
        Assert.Equal(1, await read.MistakeAnswers.CountAsync());
    }

    private class FailingSave : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default) =>
            throw new DbUpdateException("save failed");
    }

    [Fact]
    public async Task A_long_book_is_cut_but_practice_still_starts_with_the_oldest()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBB");
        await using (var db = home.Db())
        {
            var quiz = new Quiz { LessonId = CppLesson2Id };
            var passage = new QuizPassage { Quiz = quiz, Content = "Shared" };
            for (var i = 0; i < 310; i++)
            {
                var question = new QuizQuestion
                {
                    Prompt = $"Long {i}", Options = ["A", "B"], Answers = ["A"], OrderIndex = i,
                    // The oldest question and one of the newest.
                    Passage = i is 0 or 305 ? passage : null,
                };
                quiz.Questions.Add(question);
                db.QuizAttempts.Add(new QuizAttempt
                {
                    UserId = Learner, Quiz = quiz, TotalCount = 1, CreatedAt = home.Now.AddDays(-400 + i),
                    Answers = [new QuizAttemptAnswer { Question = question, Prompt = question.Prompt, GivenAnswer = "B" }],
                });
            }
            await db.SaveChangesAsync();
        }

        var book = await BookAsync(home);
        Assert.Equal((313, 313, MistakeService.MaxItems), (book.Total, book.DueCount, book.Items.Count));
        Assert.Equal(["LessonPrompt 1", "LessonPrompt 2", "LessonPrompt 3", "Long 309"], book.Items.Take(4).Select(i => i.Prompt));
        Assert.DoesNotContain(book.Items, i => i.Prompt == "Long 0");

        var practice = await PracticeAsync(home, CourseId);
        Assert.Equal((313, MistakeService.PracticeSize), (practice.Total, practice.Items.Count));
        Assert.Equal(["Long 0", "Long 305", "Long 1", "Long 2"], practice.Items.Take(4).Select(i => i.Prompt));
        Assert.Equal("Shared", Assert.Single(practice.Passages).Content);
        Assert.Empty((await PracticeAsync(home, Guid.NewGuid())).Items);

        // A wrong answer now puts it at the end.
        await CheckAsync(home, practice.Items[0], "B");
        Assert.Equal("Long 1", (await PracticeAsync(home)).Items[0].Prompt);
    }

    private static readonly Guid CppLesson2Id = SeedIds.CppLesson2;

    [Fact]
    public async Task Practising_changes_no_number_of_the_class()
    {
        var home = await CreateAsync();
        await SubmitLessonAsync(home, "BBB");
        var homework = await home.GiveAsync();
        await home.SubmitAsync(homework, Learner, "BBA");
        await SubmitLessonAsync(home, "BAB", Minh);

        async Task<string> ReadAsync()
        {
            await using var db = home.Db();
            var class_ = new CourseProgressService(db, FakeCurrentUser.Author);
            return JsonSerializer.Serialize(new object[]
            {
                await class_.GetLearnersAsync(CourseId, Ct), await class_.GetLearnerAsync(CourseId, Learner, Ct),
                await class_.GetWeakWordsAsync(CourseId, Ct), await class_.GetQuizzesAsync(CourseId, Ct), await class_.GetQuizAsync(CourseId, LessonId, Ct),
                await home.ResultsAsync(homework), await home.GetAsync(homework, Learner), await home.ResultAsync(homework, Learner),
                await new LessonService(db, new FakeCurrentUser(Learner, UserRole.Learner)).GetAsync(LessonId, Ct),
                await db.LessonProgress.CountAsync(), await db.ReviewCards.CountAsync(), await db.QuizAttempts.CountAsync(),
            });
        }

        var items = (await BookAsync(home)).Items;
        var before = await ReadAsync();
        for (var i = 0; i < 20; i++)
            await CheckAsync(home, items[i % 3], i % 4 == 0 ? "B" : "A");
        Assert.Equal(before, await ReadAsync());
        await using var read = home.Db();
        Assert.Equal(20, await read.MistakeAnswers.CountAsync());
    }
}
