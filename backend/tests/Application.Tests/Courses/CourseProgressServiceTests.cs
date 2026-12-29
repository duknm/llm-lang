// LỊCH SỬ THAY ĐỔI
// 2026-12-29: ClassAsync, EnrollAsync dùng chung với CourseQuizResultsTests
// 2026-12-29: thêm ca lựa chọn, giải thích và bài đọc khi xem một lần làm
// 2026-12-28: thêm ca câu gõ từng bị tính sai vì dấu chấm cuối
// 2026-12-23: thêm ca đáp án bị sửa lúc đang nộp bài, sửa cùng thời điểm nộp, và lượt sai cũ của người đã làm đúng
// 2026-12-23: đổi tên từ CourseLearnersTests; thêm từ còn yếu, hoạt động gần nhất, chi tiết người học và lần làm
// 2026-12-18: đổi namespace sang Llm.*, email mẫu sang @example.com
// 2026-12-18: tiến độ học viên tính từ LessonProgress; bỏ kiểm tra bài nộp gần nhất

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Tests.Courses;

/// <summary>The class is the C++ course of the seed data (5 lessons, owned by Author). Python belongs to the same Author.</summary>
public class CourseProgressServiceTests
{
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid PythonLesson = Guid.Parse("40000000-0000-0000-0000-000000000006");
    private static readonly Guid Course = SeedIds.CppCourse;
    private static readonly Guid Learner = SeedIds.Learner;
    private static readonly DateTime T0 = new(2026, 12, 6, 8, 0, 0, DateTimeKind.Utc);
    private static readonly CancellationToken Ct = CancellationToken.None;

    private static CourseProgressService Service(AppDbContext db, FakeCurrentUser? user = null) =>
        new(db, user ?? FakeCurrentUser.Author);

    /// <summary>Three learners, enrolled one minute apart.</summary>
    internal static async Task<AppDbContext> ClassAsync()
    {
        var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, Course, Learner, Minh, Linh);
        return db;
    }

    internal static Task EnrollAsync(AppDbContext db, Guid courseId, params Guid[] userIds)
    {
        db.Enrollments.AddRange(userIds.Select((id, i) => new Enrollment { UserId = id, CourseId = courseId, CreatedAt = T0.AddMinutes(i) }));
        return db.SaveChangesAsync();
    }

    /// <summary>One question per word. A text starting with "?" is a question that tests no word.</summary>
    private static async Task<Quiz> QuizAsync(AppDbContext db, Guid lessonId, params string[] words)
    {
        var quiz = new Quiz
        {
            LessonId = lessonId,
            Questions = words.Select((word, i) => new QuizQuestion
            {
                OrderIndex = i + 1,
                Prompt = word.StartsWith('?') ? word[1..] : $"Prompt {i}",
                WordText = word.StartsWith('?') ? null : word,
                Answers = [$"answer {i}"],
            }).ToList(),
        };
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync();
        return quiz;
    }

    /// <summary>One attempt, `minute` minutes after T0, wrong at the given question positions (from 0).</summary>
    private static async Task<QuizAttempt> AttemptAsync(AppDbContext db, Guid userId, Quiz quiz, int minute, int[] wrong, Guid? id = null)
    {
        var attempt = new QuizAttempt
        {
            Id = id ?? Guid.NewGuid(),
            UserId = userId,
            QuizId = quiz.Id,
            CreatedAt = T0.AddMinutes(minute),
            CorrectCount = quiz.Questions.Count - wrong.Length,
            TotalCount = quiz.Questions.Count,
            Passed = wrong.Length == 0,
            Answers = quiz.Questions.Select((q, i) => new QuizAttemptAnswer
            {
                QuestionId = q.Id, Prompt = q.Prompt, WordText = q.WordText, GivenAnswer = $"given {i}", IsCorrect = !wrong.Contains(i),
            }).ToList(),
        };
        db.QuizAttempts.Add(attempt);
        await db.SaveChangesAsync();
        return attempt;
    }

    private static Task<CourseWeakWordsResponse> WeakAsync(AppDbContext db) => Service(db).GetWeakWordsAsync(Course, Ct);

    private static async Task<string[]> WeakTextsAsync(AppDbContext db) => (await WeakAsync(db)).Items.Select(i => i.Text).ToArray();

    // Rule 1: who may see what

    private static Func<Task>[] AllRoutes(AppDbContext db, FakeCurrentUser user, Guid courseId, Guid userId, Guid attemptId) =>
    [
        () => Service(db, user).GetLearnersAsync(courseId, Ct),
        () => Service(db, user).GetWeakWordsAsync(courseId, Ct),
        () => Service(db, user).GetQuizzesAsync(courseId, Ct),
        () => Service(db, user).GetQuizAsync(courseId, SeedIds.CppLesson1, Ct),
        () => Service(db, user).GetLearnerAsync(courseId, userId, Ct),
        () => Service(db, user).GetAttemptAsync(courseId, userId, attemptId, Ct),
    ];

    [Fact]
    public async Task EveryRoute_IsForbidden_ForLearnersAndOtherAuthors_AndOpenForOwnerAndAdmin()
    {
        await using var db = await ClassAsync();
        var attempt = await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, "你"), 1, []);

        foreach (var user in new[] { FakeCurrentUser.Learner, FakeCurrentUser.Author2 })
            foreach (var route in AllRoutes(db, user, Course, Learner, attempt.Id))
                await Assert.ThrowsAsync<ForbiddenException>(route);
        foreach (var user in new[] { FakeCurrentUser.Author, FakeCurrentUser.Admin })
            foreach (var route in AllRoutes(db, user, Course, Learner, attempt.Id))
                await route();
    }

    [Fact]
    public async Task EveryRoute_IsNotFound_ForMissingCourse()
    {
        await using var db = await ClassAsync();
        var attempt = await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, "你"), 1, []);

        foreach (var route in AllRoutes(db, FakeCurrentUser.Admin, Guid.NewGuid(), Learner, attempt.Id))
            await Assert.ThrowsAsync<NotFoundException>(route);
    }

    [Fact]
    public async Task LearnerRoutes_AreNotFound_ForSomeoneNotEnrolledInThisCourse()
    {
        await using var db = await TestDb.CreateSeededAsync();
        await EnrollAsync(db, PythonCourse, Learner);
        // An attempt in this course without an enrollment, e.g. an Admin trying the quiz.
        var attempt = await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, "你"), 1, []);

        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetLearnerAsync(Course, Learner, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct));
    }

    [Fact]
    public async Task Attempt_IsNotFound_WhenItBelongsToAnotherCourseOrAnotherLearner()
    {
        await using var db = await ClassAsync();
        await EnrollAsync(db, PythonCourse, Learner);
        var other = await AttemptAsync(db, Learner, await QuizAsync(db, PythonLesson, "他"), 1, []);
        var minhs = await AttemptAsync(db, Minh, await QuizAsync(db, SeedIds.CppLesson1, "你"), 1, []);

        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetAttemptAsync(Course, Learner, other.Id, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetAttemptAsync(Course, Learner, minhs.Id, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetAttemptAsync(Course, Learner, Guid.NewGuid(), Ct));
        Assert.Equal(other.Id, (await Service(db).GetAttemptAsync(PythonCourse, Learner, other.Id, Ct)).Attempt.Id);
    }

    [Fact]
    public async Task DataFromAnotherCourse_NeverShows()
    {
        await using var db = await ClassAsync();
        await EnrollAsync(db, PythonCourse, Learner);
        await AttemptAsync(db, Learner, await QuizAsync(db, PythonLesson, "他"), 1, [0]);
        await TestDb.AddProgressAsync(db, Learner, PythonLesson);

        var learner = (await Service(db).GetLearnersAsync(Course, Ct)).Learners[0];
        Assert.Equal((0, null, 0), (learner.CompletedLessons, learner.LastActivityAt, learner.WeakWordCount));
        var weak = await WeakAsync(db);
        Assert.Equal((0, 0), (weak.Total, weak.AttemptedLearners));
        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);
        Assert.Equal((0, 0), (page.WeakTotal, page.AttemptTotal));
        Assert.Empty(page.RecentAttempts);
        Assert.DoesNotContain(page.Lessons, l => l.LessonId == PythonLesson);
    }

    [Fact]
    public async Task LearnerPage_NeverShowsAnotherLearnersData()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你", "好");
        var mine = await AttemptAsync(db, Learner, quiz, 1, [0]);
        await AttemptAsync(db, Minh, quiz, 2, [0, 1]);

        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);

        Assert.Equal([("你", 1)], page.WeakWords.Select(w => (w.Text, w.WrongCount)));
        Assert.Equal(mine.Id, Assert.Single(page.RecentAttempts).Id);
        Assert.Equal((1, 50, mine.Id), (page.AttemptTotal, page.Lessons[0].LatestScorePercent, page.Lessons[0].LatestAttemptId));
        Assert.Equal((1, T0.AddMinutes(1)), (page.Learner.WeakWordCount, page.Learner.LastActivityAt));
    }

    // Rule 2: who counts

    [Fact]
    public async Task OwnerNeverCounts_EvenWhenEnrolled_NorDoesAnAdminTryingTheQuiz()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你", "好");
        await AttemptAsync(db, Learner, quiz, 1, [0]);
        await EnrollAsync(db, Course, SeedIds.Author);
        var owners = await AttemptAsync(db, SeedIds.Author, quiz, 2, [0, 1]);
        await AttemptAsync(db, SeedIds.Admin, quiz, 3, [0, 1]);

        var learners = await Service(db).GetLearnersAsync(Course, Ct);
        Assert.Equal(3, learners.Total);
        Assert.Equal([Learner, Minh, Linh], learners.Learners.Select(l => l.UserId));
        var weak = await WeakAsync(db);
        Assert.Equal(1, weak.AttemptedLearners);
        var item = Assert.Single(weak.Items);
        Assert.Equal(("你", 1, 1, 1), (item.Text, item.WeakLearners, item.AttemptedLearners, item.WrongCount));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetLearnerAsync(Course, SeedIds.Author, Ct));
        await Assert.ThrowsAsync<NotFoundException>(() => Service(db).GetAttemptAsync(Course, SeedIds.Author, owners.Id, Ct));
    }

    [Fact]
    public async Task EnrolledAdmin_CountsAsLearner()
    {
        await using var db = await ClassAsync();
        await EnrollAsync(db, Course, SeedIds.Admin);
        await AttemptAsync(db, SeedIds.Admin, await QuizAsync(db, SeedIds.CppLesson1, "你"), 1, [0]);

        Assert.Equal(4, (await Service(db).GetLearnersAsync(Course, Ct)).Total);
        Assert.Equal(1, (await WeakAsync(db)).AttemptedLearners);
        Assert.Equal(1, (await Service(db).GetLearnerAsync(Course, SeedIds.Admin, Ct)).WeakTotal);
    }

    [Fact]
    public async Task Learners_ReturnsProgress_AndIsEmptyWithoutEnrollments()
    {
        await using var db = await TestDb.CreateSeededAsync();
        Assert.Equal(0, (await Service(db).GetLearnersAsync(Course, Ct)).Total);

        await EnrollAsync(db, Course, Learner, Minh, Linh);
        await TestDb.AddProgressAsync(db, Learner, SeedIds.CppLesson1);
        await TestDb.AddProgressAsync(db, Learner, SeedIds.CppLesson2);
        await TestDb.AddProgressAsync(db, Minh, SeedIds.CppLesson1);

        var learners = (await Service(db).GetLearnersAsync(Course, Ct)).Learners;
        Assert.Equal([(2, 5, 40), (1, 5, 20), (0, 5, 0)], learners.Select(l => (l.CompletedLessons, l.TotalLessons, l.ProgressPercent)));
        Assert.Equal(("learner@example.com", T0), (learners[0].Email, learners[0].EnrolledAt));
    }

    [Fact]
    public async Task Learners_AreLimited_ButTotalIsNot()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var users = Enumerable.Range(0, CourseProgressService.MaxLearners + 1)
            .Select(i => new User { Email = $"u{i}@example.com", DisplayName = $"U{i}" }).ToList();
        db.Users.AddRange(users);
        await EnrollAsync(db, Course, users.Select(u => u.Id).ToArray());

        var result = await Service(db).GetLearnersAsync(Course, Ct);

        Assert.Equal(CourseProgressService.MaxLearners + 1, result.Total);
        Assert.Equal(users.Take(CourseProgressService.MaxLearners).Select(u => u.Id), result.Learners.Select(l => l.UserId));
    }

    // Rule 3: weak means wrong in the latest attempt

    [Fact]
    public async Task RetakingCorrectly_ClearsTheWord_ButKeepsTheWrongCount()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你", "好");
        await AttemptAsync(db, Learner, quiz, 1, [0, 1]);
        await AttemptAsync(db, Learner, quiz, 2, [0, 1]);
        await AttemptAsync(db, Learner, quiz, 3, [1]);

        var item = Assert.Single((await WeakAsync(db)).Items);
        Assert.Equal(("好", 1, 1, 3), (item.Text, item.WeakLearners, item.AttemptedLearners, item.WrongCount));
        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);
        Assert.Equal(("好", 3), (Assert.Single(page.WeakWords).Text, page.WeakWords[0].WrongCount));
        Assert.Equal(1, page.Learner.WeakWordCount);

        await AttemptAsync(db, Learner, quiz, 4, []);
        Assert.Empty((await WeakAsync(db)).Items);
    }

    [Fact]
    public async Task WrongCount_IncludesLearnersWhoGotItRightSince()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        await AttemptAsync(db, Learner, quiz, 1, [0]);
        await AttemptAsync(db, Minh, quiz, 2, [0]);
        await AttemptAsync(db, Minh, quiz, 3, [0]);
        await AttemptAsync(db, Minh, quiz, 4, []);

        var item = Assert.Single((await WeakAsync(db)).Items);

        Assert.Equal((1, 2, 3), (item.WeakLearners, item.AttemptedLearners, item.WrongCount));
    }

    [Fact]
    public async Task GettingItWrongAgain_MakesTheWordWeakAgain()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        // Stored out of order: only the time counts.
        await AttemptAsync(db, Learner, quiz, 5, [0]);
        await AttemptAsync(db, Learner, quiz, 1, []);

        Assert.Equal(["你"], await WeakTextsAsync(db));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AttemptsAtTheSameMoment_AreDecidedById(bool higherIdFirst)
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "wrong in low", "wrong in high");
        var low = Guid.Parse("7fffffff-0000-0000-0000-000000000000");
        var high = Guid.Parse("80000000-0000-0000-0000-000000000000");
        var ids = higherIdFirst ? new[] { high, low } : [low, high];
        foreach (var id in ids)
            await AttemptAsync(db, Learner, quiz, 1, id == low ? [0] : [1], id);

        Assert.Equal(["wrong in high"], await WeakTextsAsync(db));
        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);
        Assert.Equal([(high, true), (low, false)], page.RecentAttempts.Select(a => (a.Id, a.IsLatest)));
        Assert.Equal(high, page.Lessons[0].LatestAttemptId);
        Assert.True((await Service(db).GetAttemptAsync(Course, Learner, high, Ct)).Attempt.IsLatest);
        Assert.False((await Service(db).GetAttemptAsync(Course, Learner, low, Ct)).Attempt.IsLatest);
    }

    [Fact]
    public async Task LatestAttempt_IsPerLearnerAndPerQuiz()
    {
        await using var db = await ClassAsync();
        var first = await QuizAsync(db, SeedIds.CppLesson1, "你");
        var second = await QuizAsync(db, SeedIds.CppLesson2, "好");
        await AttemptAsync(db, Learner, first, 1, [0]);
        await AttemptAsync(db, Learner, second, 2, []);
        await AttemptAsync(db, Minh, first, 3, []);

        Assert.Equal(["你"], await WeakTextsAsync(db));
    }

    [Fact]
    public async Task WordWeakInTwoLessons_IsOneWord_WithBothLessons_AndEveryRouteAgrees()
    {
        await using var db = await ClassAsync();
        // Asked twice in the first quiz, and wrong once is enough.
        var first = await QuizAsync(db, SeedIds.CppLesson1, "你", "你", "?Chọn nghĩa");
        var second = await QuizAsync(db, SeedIds.CppLesson2, "你");
        await AttemptAsync(db, Learner, second, 1, [0]);
        await AttemptAsync(db, Learner, first, 2, [1, 2]);

        var word = (await WeakAsync(db)).Items.Single(i => !i.IsQuestion);
        Assert.Equal(("你", 1, 1, 2), (word.Text, word.WeakLearners, word.AttemptedLearners, word.WrongCount));
        Assert.Equal([SeedIds.CppLesson1, SeedIds.CppLesson2], word.Lessons.Select(l => l.Id));

        var listed = (await Service(db).GetLearnersAsync(Course, Ct)).Learners[0];
        Assert.Equal((1, 1), (listed.WeakWordCount, listed.WeakQuestionCount));
        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);
        Assert.Equal(listed, page.Learner);
        Assert.Equal(listed.WeakWordCount + listed.WeakQuestionCount, page.WeakTotal);
        Assert.Equal([SeedIds.CppLesson1, SeedIds.CppLesson2], page.WeakWords.Single(w => !w.IsQuestion).Lessons.Select(l => l.Id));

        // Right in one lesson, still wrong in the other.
        await AttemptAsync(db, Learner, first, 3, []);
        word = Assert.Single((await WeakAsync(db)).Items);
        Assert.Equal([SeedIds.CppLesson2], word.Lessons.Select(l => l.Id));
    }

    // Rule 4: grouping by the copied word or prompt

    [Fact]
    public async Task AnswersWithoutWord_AreGroupedByPrompt_AndMarkedAsQuestions()
    {
        await using var db = await ClassAsync();
        await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, "?Nghe", "?Nghe", "Nghe"), 1, [0, 1, 2]);

        var items = (await WeakAsync(db)).Items;

        Assert.Equal([("Nghe", false, 1), ("Nghe", true, 2)], items.Select(i => (i.Text, i.IsQuestion, i.WrongCount)));
        var learner = (await Service(db).GetLearnersAsync(Course, Ct)).Learners[0];
        Assert.Equal((1, 1), (learner.WeakWordCount, learner.WeakQuestionCount));
    }

    [Fact]
    public async Task DeletedAndEditedQuestions_CountWithTheirCopy()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你", "好");
        await AttemptAsync(db, Learner, quiz, 1, [0, 1]);
        quiz.Questions[1].WordText = "changed";
        db.QuizQuestions.Remove(quiz.Questions[0]);
        await db.SaveChangesAsync();
        Assert.Null((await db.QuizAttemptAnswers.SingleAsync(a => a.WordText == "你")).QuestionId);

        Assert.Equal(["你", "好"], await WeakTextsAsync(db));
    }

    // Rule 5: numbers and order

    [Fact]
    public async Task WeakWords_AreOrdered_ByLearners_ThenShare_ThenText()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "z two", "a one of three", "never wrong");
        await AttemptAsync(db, Learner, quiz, 1, [0, 1]);
        await AttemptAsync(db, Minh, quiz, 1, [0]);
        await AttemptAsync(db, Linh, quiz, 1, []);
        await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson2, "c one of one", "B one of one"), 1, [0, 1]);

        var weak = await WeakAsync(db);

        Assert.Equal(
            [("z two", 2, 3), ("B one of one", 1, 1), ("c one of one", 1, 1), ("a one of three", 1, 3)],
            weak.Items.Select(i => (i.Text, i.WeakLearners, i.AttemptedLearners)));
        Assert.Equal((3, 4), (weak.AttemptedLearners, weak.Total));
    }

    [Fact]
    public async Task WeakWords_AreLimited_ButTotalsAreNot()
    {
        await using var db = await ClassAsync();
        var words = Enumerable.Range(0, CourseProgressService.MaxLearnerWeakWords + 1).Select(i => $"w{i:000}").ToArray();
        await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, words), 1, Enumerable.Range(0, words.Length).ToArray());

        var weak = await WeakAsync(db);
        Assert.Equal(words.Length, weak.Total);
        Assert.Equal(words.Take(CourseProgressService.MaxClassWeakWords), weak.Items.Select(i => i.Text));
        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);
        Assert.Equal(words.Length, page.WeakTotal);
        Assert.Equal(words.Take(CourseProgressService.MaxLearnerWeakWords), page.WeakWords.Select(i => i.Text));
    }

    [Fact]
    public async Task LearnerWeakWords_AreOrdered_ByWrongCount_ThenText()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "b", "a", "often");
        await AttemptAsync(db, Learner, quiz, 1, [2]);
        await AttemptAsync(db, Learner, quiz, 2, [0, 1, 2]);

        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);

        Assert.Equal([("often", 2), ("a", 1), ("b", 1)], page.WeakWords.Select(w => (w.Text, w.WrongCount)));
    }

    // Rule 6: last activity

    [Fact]
    public async Task LastActivity_IsTheLaterOfAttemptAndCompletion()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        await AttemptAsync(db, Learner, quiz, 10, [0]);
        await AttemptAsync(db, Learner, quiz, 30, [0]);
        await AttemptAsync(db, Minh, quiz, 10, []);
        db.LessonProgress.AddRange(
            new LessonProgress { UserId = Learner, LessonId = SeedIds.CppLesson2, CreatedAt = T0.AddMinutes(20) },
            new LessonProgress { UserId = Minh, LessonId = SeedIds.CppLesson1, CreatedAt = T0.AddMinutes(10) },
            new LessonProgress { UserId = Minh, LessonId = SeedIds.CppLesson2, CreatedAt = T0.AddMinutes(40) });
        await db.SaveChangesAsync();

        async Task<IEnumerable<DateTime?>> LastAsync() =>
            (await Service(db).GetLearnersAsync(Course, Ct)).Learners.Select(l => l.LastActivityAt);
        Assert.Equal([T0.AddMinutes(30), T0.AddMinutes(40), null], await LastAsync());

        db.LessonProgress.Add(new LessonProgress { UserId = Linh, LessonId = SeedIds.CppLesson1, CreatedAt = T0.AddMinutes(50) });
        await db.SaveChangesAsync();
        Assert.Equal(T0.AddMinutes(50), (await LastAsync()).Last());
    }

    // The learner page and one attempt

    [Fact]
    public async Task LearnerPage_ListsLessonsInCourseOrder_WithScores()
    {
        await using var db = await ClassAsync();
        var language = await TestDb.AddLanguageAsync(db);
        (await db.Courses.SingleAsync(c => c.Id == Course)).LanguageId = language.Id;
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "a", "b", "c");
        await QuizAsync(db, SeedIds.CppLesson2, "d");
        await AttemptAsync(db, Learner, quiz, 1, [0]);
        var latest = await AttemptAsync(db, Learner, quiz, 2, [0, 1]);
        await TestDb.AddProgressAsync(db, Learner, SeedIds.CppLesson1);

        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);

        Assert.Equal((await CourseOutline.GetLessonsAsync(db, Course, Ct)).Select(l => l.Id), page.Lessons.Select(l => l.LessonId));
        Assert.Equal("zh", page.Language!.Code);
        var first = page.Lessons[0];
        Assert.StartsWith("Chương 1", first.ChapterTitle);
        Assert.Equal(
            (true, true, 2, 66, 33, T0.AddMinutes(2), latest.Id),
            (first.IsCompleted, first.HasQuiz, first.AttemptCount, first.BestScorePercent, first.LatestScorePercent, first.LatestAttemptAt, first.LatestAttemptId));
        Assert.Equal((false, true, 0, null, null), (page.Lessons[1].IsCompleted, page.Lessons[1].HasQuiz, page.Lessons[1].AttemptCount, page.Lessons[1].BestScorePercent, page.Lessons[1].LatestAttemptId));
        Assert.False(page.Lessons[2].HasQuiz);
    }

    [Fact]
    public async Task RecentAttempts_AreLimited_ButTheLatestOfEachLessonStaysReachable()
    {
        await using var db = await ClassAsync();
        var old = await AttemptAsync(db, Learner, await QuizAsync(db, SeedIds.CppLesson1, "你"), 0, []);
        var quiz = await QuizAsync(db, SeedIds.CppLesson2, "好");
        for (var i = 1; i <= CourseProgressService.MaxRecentAttempts; i++)
            await AttemptAsync(db, Learner, quiz, i, []);

        var page = await Service(db).GetLearnerAsync(Course, Learner, Ct);

        Assert.Equal(CourseProgressService.MaxRecentAttempts + 1, page.AttemptTotal);
        Assert.Equal(CourseProgressService.MaxRecentAttempts, page.RecentAttempts.Count);
        Assert.Equal(T0.AddMinutes(CourseProgressService.MaxRecentAttempts), page.RecentAttempts[0].SubmittedAt);
        Assert.DoesNotContain(page.RecentAttempts, a => a.Id == old.Id);
        Assert.Equal(old.Id, page.Lessons[0].LatestAttemptId);
        Assert.Equal(old.Id, (await Service(db).GetAttemptAsync(Course, Learner, old.Id, Ct)).Attempt.Id);
    }

    [Fact]
    public async Task Attempt_ShowsCurrentAnswers_OnlyWhileThePromptIsTheSame()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "deleted", "prompt changed", "answer changed", "same");
        var attempt = await AttemptAsync(db, Learner, quiz, 1, [0, 1, 2, 3]);
        db.QuizQuestions.Remove(quiz.Questions[0]);
        quiz.Questions.Single(q => q.WordText == "prompt changed").Prompt = "Another question";
        quiz.Questions.Single(q => q.WordText == "answer changed").Answers = ["new answer"];
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var response = await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct);

        Assert.Equal(
            [
                ("prompt changed", "Prompt 1", QuestionState.PromptChanged, ""),
                ("answer changed", "Prompt 2", QuestionState.Edited, "new answer"),
                ("same", "Prompt 3", QuestionState.Unchanged, "answer 3"),
                ("deleted", "Prompt 0", QuestionState.Deleted, ""),
            ],
            response.Answers.Select(a => (a.WordText!, a.Prompt, a.QuestionState, string.Join(",", a.CurrentAnswers))));
        Assert.Equal("given 3", response.Answers[2].GivenAnswer);
        Assert.Equal((0, 4, 0, false), (response.Attempt.CorrectCount, response.Attempt.TotalCount, response.Attempt.ScorePercent, response.Attempt.Passed));
    }

    [Fact]
    public async Task Attempt_MadeAfterTheEdit_HasTheRightAnswers()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        quiz.Questions[0].Answers = ["new answer"];
        await db.SaveChangesAsync();
        var afterEdit = (int)(DateTime.UtcNow.AddDays(1) - T0).TotalMinutes;
        var attempt = await AttemptAsync(db, Learner, quiz, afterEdit, [0]);

        var answer = Assert.Single((await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct)).Answers);

        Assert.Equal((QuestionState.Unchanged, "new answer"), (answer.QuestionState, Assert.Single(answer.CurrentAnswers)));
    }

    /// <summary>The learner's answer was graded with the old answers while the author was saving new ones.</summary>
    [Theory]
    [InlineData("old answer", true)]
    [InlineData("new answer", false)]
    public async Task Attempt_GradedWithTheOldAnswers_IsEdited_EvenWhenTheEditIsDatedBeforeIt(string given, bool wasCorrect)
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        quiz.Questions[0].Answers = ["new answer"];
        await db.SaveChangesAsync();
        var attempt = await AttemptAsync(db, Learner, quiz, 1, wasCorrect ? [] : [0]);
        attempt.Answers[0].GivenAnswer = given;
        attempt.CreatedAt = quiz.Questions[0].UpdatedAt!.Value.AddMilliseconds(1);
        await db.SaveChangesAsync();

        var answer = Assert.Single((await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct)).Answers);

        Assert.Equal((wasCorrect, QuestionState.Edited), (answer.IsCorrect, answer.QuestionState));
        Assert.Equal("new answer", Assert.Single(answer.CurrentAnswers));
    }

    /// <summary>Graded before end marks were ignored: the grade stays, and only the label of the answer changes.</summary>
    [Fact]
    public async Task Attempt_FailedForAFullStop_KeepsItsGrade()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        quiz.Questions[0].Type = QuizQuestionType.TypedAnswer;
        await db.SaveChangesAsync();
        var afterEdit = (int)(DateTime.UtcNow.AddDays(1) - T0).TotalMinutes;
        var attempt = await AttemptAsync(db, Learner, quiz, afterEdit, [0]);
        attempt.Answers[0].GivenAnswer = $"{quiz.Questions[0].Answers[0]}.";
        await db.SaveChangesAsync();

        var response = await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct);

        var answer = Assert.Single(response.Answers);
        Assert.Equal((false, QuestionState.Edited), (answer.IsCorrect, answer.QuestionState));
        Assert.Equal(0, response.Attempt.CorrectCount);
        Assert.Equal(["你"], await WeakTextsAsync(db));
    }

    [Fact]
    public async Task Attempt_MadeAtTheMomentOfTheEdit_IsEdited()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "你");
        quiz.Questions[0].Answers = ["new answer"];
        await db.SaveChangesAsync();
        var attempt = await AttemptAsync(db, Learner, quiz, 1, [0]);
        attempt.CreatedAt = quiz.Questions[0].UpdatedAt!.Value;
        await db.SaveChangesAsync();

        var answer = Assert.Single((await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct)).Answers);

        Assert.Equal(QuestionState.Edited, answer.QuestionState);
    }

    /// <summary>
    /// "alone" stands on its own; "a1", "a2" and "a3" are about passage A, "b1" about passage B, and "typed" has no options.
    /// </summary>
    private static async Task<(Quiz Quiz, QuizPassage A, QuizPassage B)> ReadingQuizAsync(AppDbContext db, int minuteOfA = 0)
    {
        var quiz = await QuizAsync(db, SeedIds.CppLesson1, "alone", "a1", "a2", "a3", "b1", "typed");
        var a = new QuizPassage { QuizId = quiz.Id, Title = "Title A", Content = "Content A", Source = "Source A", CreatedAt = T0.AddMinutes(minuteOfA) };
        var b = new QuizPassage { QuizId = quiz.Id, Content = "Content B", CreatedAt = T0 };
        db.QuizPassages.AddRange(b, a);
        foreach (var question in quiz.Questions)
        {
            question.Type = question.WordText == "typed" ? QuizQuestionType.TypedAnswer : QuizQuestionType.SingleChoice;
            question.Options = question.WordText == "typed" ? [] : [question.Answers[0], $"other {question.WordText}"];
            question.Explanation = $"because {question.WordText}";
            question.AudioText = $"audio {question.WordText}";
            question.PassageId = question.WordText![0] switch { 'b' => b.Id, 'a' when question.WordText != "alone" => a.Id, _ => null };
        }
        await db.SaveChangesAsync();
        return (quiz, a, b);
    }

    /// <summary>Minutes from T0 to a moment after everything the test saves.</summary>
    private static int Later => (int)(DateTime.UtcNow.AddDays(1) - T0).TotalMinutes;

    [Fact]
    public async Task Attempt_ShowsOptionsAndExplanations_AndEachPassageOnce()
    {
        await using var db = await ClassAsync();
        var (quiz, a, b) = await ReadingQuizAsync(db);
        var attempt = await AttemptAsync(db, Learner, quiz, Later, [0, 1, 2, 3, 4, 5]);
        db.ChangeTracker.Clear();

        var response = await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct);

        Assert.All(response.Answers, x => Assert.Equal(QuestionState.Unchanged, x.QuestionState));
        Assert.Equal(
            [
                ("answer 0,other alone", "because alone", "audio alone", null),
                ("answer 1,other a1", "because a1", "audio a1", a.Id),
                ("answer 2,other a2", "because a2", "audio a2", a.Id),
                ("answer 3,other a3", "because a3", "audio a3", a.Id),
                ("answer 4,other b1", "because b1", "audio b1", b.Id),
                ("", "because typed", "audio typed", (Guid?)null),
            ],
            response.Answers.Select(x => (string.Join(",", x.Options), x.Explanation!, x.AudioText!, x.PassageId)));
        Assert.Equal(
            [new(a.Id, "Title A", "Content A", "Source A", false), new(b.Id, null, "Content B", null, false)],
            response.Passages);
    }

    [Fact]
    public async Task Attempt_ShowsNothingOfAQuestionWithAnotherPrompt_NorItsPassage()
    {
        await using var db = await ClassAsync();
        var (quiz, a, _) = await ReadingQuizAsync(db);
        var attempt = await AttemptAsync(db, Learner, quiz, Later, [0, 1, 2, 3, 4, 5]);
        QuizQuestion Find(string word) => quiz.Questions.Single(q => q.WordText == word);
        Find("a1").Options = ["new option", "answer 1"];
        Find("a2").Prompt = "Another question";
        Find("b1").Prompt = "Another question";
        db.QuizQuestions.Remove(Find("a3"));
        await db.SaveChangesAsync();
        attempt.CreatedAt = Find("a1").UpdatedAt!.Value;
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var response = await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct);

        var byWord = response.Answers.ToDictionary(x => x.WordText!);
        Assert.Equal(
            (QuestionState.Edited, "new option,answer 1", "because a1", a.Id),
            (byWord["a1"].QuestionState, string.Join(",", byWord["a1"].Options), byWord["a1"].Explanation, byWord["a1"].PassageId));
        foreach (var (word, state) in new[]
                 {
                     ("a2", QuestionState.PromptChanged), ("b1", QuestionState.PromptChanged), ("a3", QuestionState.Deleted),
                 })
        {
            var answer = byWord[word];
            Assert.Equal((state, null, null, null), (answer.QuestionState, answer.Explanation, answer.AudioText, answer.PassageId));
            Assert.Empty(answer.Options);
            Assert.Empty(answer.CurrentAnswers);
        }
        Assert.Equal(a.Id, Assert.Single(response.Passages).Id);
    }

    [Theory]
    [InlineData(-1, true)]
    [InlineData(0, true)]
    [InlineData(1, false)]
    public async Task Attempt_SaysWhichPassageWasSavedSince_WithoutCallingItsQuestionsEdited(int msAfterTheEdit, bool isEdited)
    {
        await using var db = await ClassAsync();
        var (quiz, a, b) = await ReadingQuizAsync(db);
        var attempt = await AttemptAsync(db, Learner, quiz, 1, [0, 1, 2, 3, 4, 5]);
        // The questions were saved just now: they must be older than every moment tested.
        await Task.Delay(50);
        a.Content = "New content";
        await db.SaveChangesAsync();
        attempt.CreatedAt = a.UpdatedAt!.Value.AddMilliseconds(msAfterTheEdit);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var response = await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct);

        Assert.Equal([(a.Id, "New content", isEdited), (b.Id, "Content B", false)], response.Passages.Select(p => (p.Id, p.Content, p.IsEdited)));
        Assert.All(response.Answers, x => Assert.Equal(QuestionState.Unchanged, x.QuestionState));
    }

    /// <summary>It has no UpdatedAt yet, but the learner cannot have read it.</summary>
    [Fact]
    public async Task Attempt_CountsAPassageAddedSince_AsSavedSince()
    {
        await using var db = await ClassAsync();
        var (quiz, a, b) = await ReadingQuizAsync(db, minuteOfA: 6);
        var attempt = await AttemptAsync(db, Learner, quiz, 5, [0, 1, 2, 3, 4, 5]);
        db.ChangeTracker.Clear();

        var passages = (await Service(db).GetAttemptAsync(Course, Learner, attempt.Id, Ct)).Passages;

        Assert.Equal([(a.Id, true), (b.Id, false)], passages.Select(p => (p.Id, p.IsEdited)));
    }
}
