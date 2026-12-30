// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca câu trả lời bằng số
// 2026-12-29: tạo file, kết quả của lớp theo từng bài quiz

using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Llm.Application.Quizzes;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Llm.Application.Tests.Courses.CourseProgressServiceTests;

namespace Llm.Application.Tests.Courses;

/// <summary>The class is that of CourseProgressServiceTests: Learner, Minh and Linh in the C++ course of Author.</summary>
public class CourseQuizResultsTests
{
    private static readonly Guid Course = SeedIds.CppCourse;
    private static readonly Guid Lesson = SeedIds.CppLesson1;
    private static readonly Guid Learner = SeedIds.Learner;
    private static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    private static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly Guid PythonCourse = Guid.Parse("20000000-0000-0000-0000-000000000002");
    private static readonly Guid PythonLesson = Guid.Parse("40000000-0000-0000-0000-000000000006");
    private static readonly CancellationToken Ct = CancellationToken.None;

    /// <summary>Later than everything a test saves, so that no question counts as edited since.</summary>
    private static readonly DateTime Tomorrow = DateTime.UtcNow.Date.AddDays(1);

    private static CourseProgressService Service(AppDbContext db) => new(db, FakeCurrentUser.Author);
    private static Task<CourseQuizzesResponse> ListAsync(AppDbContext db) => Service(db).GetQuizzesAsync(Course, Ct);
    private static Task<CourseQuizResponse> ResultAsync(AppDbContext db, Guid? lessonId = null) => Service(db).GetQuizAsync(Course, lessonId ?? Lesson, Ct);

    /// <summary>`count` questions with the options A to D, of which A is right.</summary>
    private static async Task<Quiz> QuizAsync(AppDbContext db, Guid lessonId, int count, int passPercent = 50)
    {
        var quiz = new Quiz
        {
            LessonId = lessonId,
            PassPercent = passPercent,
            Questions = Enumerable.Range(1, count).Select(i => new QuizQuestion
            {
                OrderIndex = i, Type = QuizQuestionType.SingleChoice, Prompt = $"Question {i}", Options = ["A", "B", "C", "D"], Answers = ["A"],
            }).ToList(),
        };
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync();
        return quiz;
    }

    private static Task AddQuestionsAsync(AppDbContext db, Quiz quiz, int count)
    {
        var next = quiz.Questions.Count + 1;
        db.QuizQuestions.AddRange(Enumerable.Range(next, count).Select(i => new QuizQuestion
        {
            QuizId = quiz.Id, OrderIndex = i, Type = QuizQuestionType.SingleChoice, Prompt = $"Question {i}", Options = ["A", "B"], Answers = ["A"],
        }));
        return db.SaveChangesAsync();
    }

    /// <summary>Graded like a real submission. One letter per question; "-" leaves it blank.</summary>
    private static Task<QuizAttempt> TakeAsync(AppDbContext db, Guid userId, Quiz quiz, int minute, string letters) =>
        AnswerAsync(db, userId, quiz, minute, letters.Select(c => c == '-' ? " " : c.ToString()).ToArray());

    private static async Task<QuizAttempt> AnswerAsync(AppDbContext db, Guid userId, Quiz quiz, int minute, params string[] given)
    {
        var questions = quiz.Questions.OrderBy(q => q.OrderIndex).ToList();
        Assert.Equal(questions.Count, given.Length);
        var attempt = new QuizAttempt
        {
            UserId = userId,
            QuizId = quiz.Id,
            CreatedAt = Tomorrow.AddMinutes(minute),
            TotalCount = questions.Count,
            Answers = questions.Zip(given, (q, text) => new QuizAttemptAnswer
            {
                QuestionId = q.Id, Prompt = q.Prompt, GivenAnswer = text, IsCorrect = QuizGrading.IsCorrect(q, text),
            }).ToList(),
        };
        attempt.CorrectCount = attempt.Answers.Count(a => a.IsCorrect);
        attempt.Passed = QuizGrading.IsPassed(attempt.CorrectCount, attempt.TotalCount, quiz.PassPercent);
        db.QuizAttempts.Add(attempt);
        await db.SaveChangesAsync();
        return attempt;
    }

    private static string Counts(QuestionStatsItem q) =>
        $"{q.WrongLearners}/{q.AnsweredLearners} wrong, {q.BlankLearners} blank, {string.Join(" ", q.Options.Select(o => $"{o.Text}{o.Learners}"))}, {q.UnmatchedLearners} gone";

    // Who counts

    [Fact]
    public async Task OnlyTheLatestAttemptOfEachLearner_Counts()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 4);
        await TakeAsync(db, Learner, quiz, 1, "AAAB");
        // Stored out of order: only the time counts.
        var latest = await TakeAsync(db, Learner, quiz, 9, "BBBA");
        await TakeAsync(db, Learner, quiz, 5, "CCCC");
        var minhs = await TakeAsync(db, Minh, quiz, 3, "AAAA");

        var item = Assert.Single((await ListAsync(db)).Quizzes);
        // (25 + 100) / 2, rounded down.
        Assert.Equal((2, 1, 62, Tomorrow.AddMinutes(9)), (item.AttemptedLearners, item.PassedLearners, item.AverageScorePercent, item.LastSubmittedAt));

        var result = await ResultAsync(db);
        Assert.Equal((3, 2, 1, 62, 100, 25, 50), (result.LearnerCount, result.AttemptedLearners, result.PassedLearners, result.AverageScorePercent, result.HighestScorePercent, result.LowestScorePercent, result.PassPercent));
        Assert.Equal(
            [
                (Learner, latest.Id, 25, false, 75, 3, Tomorrow.AddMinutes(9)),
                (Minh, minhs.Id, 100, true, 100, 1, Tomorrow.AddMinutes(3)),
            ],
            result.Attempted.Select(a => (a.UserId, a.LatestAttemptId, a.ScorePercent, a.Passed, a.BestScorePercent, a.AttemptCount, a.SubmittedAt)));
        Assert.Equal("learner@example.com", result.Attempted[0].Email);
        Assert.Equal([Linh], result.NotAttempted.Select(l => l.UserId));
        Assert.Equal(["1/2 wrong, 0 blank, A1 B1 C0 D0, 0 gone", "0/2 wrong, 0 blank, A2 B0 C0 D0, 0 gone"], new[] { result.Questions[0], result.Questions[3] }.Select(Counts));
    }

    [Fact]
    public async Task TheOwner_AndPeopleOutsideTheClass_NeverCount()
    {
        await using var db = await ClassAsync();
        await EnrollAsync(db, Course, SeedIds.Author);
        var quiz = await QuizAsync(db, Lesson, 1);
        await TakeAsync(db, Learner, quiz, 1, "A");
        await TakeAsync(db, Minh, quiz, 2, "B");
        await TakeAsync(db, SeedIds.Author, quiz, 3, "C");
        await TakeAsync(db, SeedIds.Admin, quiz, 4, "D");
        // Minh leaves the class.
        db.Enrollments.Remove(await db.Enrollments.SingleAsync(e => e.UserId == Minh && e.CourseId == Course));
        await db.SaveChangesAsync();

        var list = await ListAsync(db);
        Assert.Equal((2, 1, 100, Tomorrow.AddMinutes(1)), (list.LearnerCount, list.Quizzes[0].AttemptedLearners, list.Quizzes[0].AverageScorePercent, list.Quizzes[0].LastSubmittedAt));
        Assert.Equal((1, 1, 1), (list.Chapters[0].CorrectCount, list.Chapters[0].TotalCount, list.Chapters[0].AttemptedLearners));
        var result = await ResultAsync(db);
        Assert.Equal((2, 1), (result.LearnerCount, result.AttemptedLearners));
        Assert.Equal([Learner], result.Attempted.Select(a => a.UserId));
        Assert.Equal([Linh], result.NotAttempted.Select(a => a.UserId));
        Assert.Equal("0/1 wrong, 0 blank, A1 B0 C0 D0, 0 gone", Counts(result.Questions[0]));
    }

    [Fact]
    public async Task AQuizNobodyTook_HasNoScores()
    {
        await using var db = await ClassAsync();
        await QuizAsync(db, Lesson, 1);

        var list = await ListAsync(db);
        var item = Assert.Single(list.Quizzes);
        Assert.Equal((3, 0, 0, null, null), (list.LearnerCount, item.AttemptedLearners, item.PassedLearners, item.AverageScorePercent, item.LastSubmittedAt));
        Assert.Empty(list.Chapters);
        var result = await ResultAsync(db);
        Assert.Equal((0, null, null, null), (result.AttemptedLearners, result.AverageScorePercent, result.HighestScorePercent, result.LowestScorePercent));
        Assert.Empty(result.Attempted);
        Assert.Equal([Learner, Minh, Linh], result.NotAttempted.Select(l => l.UserId));
        Assert.Equal((0, null, false), (result.Questions[0].AnsweredLearners, result.Questions[0].WrongPercent, result.Questions[0].HasEditedAnswers));
    }

    [Fact]
    public async Task AQuizOfAnotherCourse_AndALessonWithoutOne_AreNotFound()
    {
        await using var db = await ClassAsync();
        await QuizAsync(db, PythonLesson, 1);

        await Assert.ThrowsAsync<NotFoundException>(() => ResultAsync(db, PythonLesson));
        await Assert.ThrowsAsync<NotFoundException>(() => ResultAsync(db, SeedIds.CppLesson2));
        await Assert.ThrowsAsync<NotFoundException>(() => ResultAsync(db, Guid.NewGuid()));
        Assert.Empty((await ListAsync(db)).Quizzes);
        Assert.Equal(PythonLesson, (await Service(db).GetQuizAsync(PythonCourse, PythonLesson, Ct)).LessonId);
    }

    [Fact]
    public async Task ListsOfPeople_AreLimited_ButTheNumbersAreNot()
    {
        await using var db = await TestDb.CreateSeededAsync();
        const int count = CourseProgressService.MaxLearners + 1;
        var users = Enumerable.Range(0, 2 * count).Select(i => new User { Email = $"u{i}@example.com", DisplayName = $"U{i}" }).ToList();
        db.Users.AddRange(users);
        await EnrollAsync(db, Course, users.Select(u => u.Id).ToArray());
        var quiz = await QuizAsync(db, Lesson, 1);
        foreach (var user in users.Take(count))
            db.QuizAttempts.Add(new QuizAttempt
            {
                UserId = user.Id, QuizId = quiz.Id, CreatedAt = Tomorrow, TotalCount = 1,
                Answers = [new QuizAttemptAnswer { QuestionId = quiz.Questions[0].Id, Prompt = "Question 1", GivenAnswer = "B" }],
            });
        await db.SaveChangesAsync();

        var result = await ResultAsync(db);

        Assert.Equal((2 * count, count, count), (result.LearnerCount, result.AttemptedLearners, result.Questions[0].WrongLearners));
        // By enrollment, like the class.
        Assert.Equal(users.Take(count - 1).Select(u => u.Id), result.Attempted.Select(l => l.UserId));
        Assert.Equal(users.Skip(count).Take(count - 1).Select(u => u.Id), result.NotAttempted.Select(l => l.UserId));
    }

    // Averages

    [Fact]
    public async Task TheAverage_IsRoundedDownOnce_FromTheCorrectAnswers()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 3);
        await TakeAsync(db, Learner, quiz, 1, "ABB");
        await TakeAsync(db, Minh, quiz, 2, "AAB");

        // 33.3 + 66.7. Rounded one by one it would be 49.
        Assert.Equal(50, (await ListAsync(db)).Quizzes[0].AverageScorePercent);
        Assert.Equal(50, (await ResultAsync(db)).AverageScorePercent);

        // The same scores with quizzes of different lengths: 1 of 3, and 4 of 6.
        await AddQuestionsAsync(db, quiz, 3);
        await TakeAsync(db, Minh, quiz, 3, "AAAABB");
        Assert.Equal(50, (await ResultAsync(db)).AverageScorePercent);
    }

    [Fact]
    public async Task TheAverage_IsOfPercentages_AlsoWhenTheQuizGotMoreQuestions()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 3);
        await TakeAsync(db, Learner, quiz, 1, "ABB");
        await AddQuestionsAsync(db, quiz, 4);
        await TakeAsync(db, Minh, quiz, 2, "AAAAAAA");
        await TakeAsync(db, Linh, quiz, 3, "AABBBBB");

        // (1/3 + 7/7 + 2/7) / 3 is 53.97%, while 10 of 17 questions is 58%.
        var result = await ResultAsync(db);
        Assert.Equal((53, 100, 28), (result.AverageScorePercent, result.HighestScorePercent, result.LowestScorePercent));
        var chapter = Assert.Single((await ListAsync(db)).Chapters);
        Assert.Equal((10, 17, 58), (chapter.CorrectCount, chapter.TotalCount, chapter.CorrectPercent));
        Assert.Equal([3, 2], new[] { result.Questions[0], result.Questions[6] }.Select(q => q.AnsweredLearners));
    }

    [Fact]
    public async Task Quizzes_AreInCourseOrder_AndChaptersCountEachLearnerOnce()
    {
        await using var db = await ClassAsync();
        var lessons = await CourseOutline.GetLessonsAsync(db, Course, Ct);
        var last = lessons.Last();
        Assert.NotEqual(lessons[0].ChapterId, last.ChapterId);
        var third = await QuizAsync(db, last.Id, 2);
        var second = await QuizAsync(db, SeedIds.CppLesson2, 1);
        var first = await QuizAsync(db, Lesson, 4);
        await TakeAsync(db, Learner, first, 1, "AAAA");
        await TakeAsync(db, Learner, first, 2, "AABB");
        await TakeAsync(db, Learner, second, 3, "A");
        await TakeAsync(db, Minh, second, 4, "B");
        Assert.Equal(lessons[0].ChapterId, lessons.Single(l => l.Id == SeedIds.CppLesson2).ChapterId);

        var list = await ListAsync(db);

        Assert.Equal([Lesson, SeedIds.CppLesson2, last.Id], list.Quizzes.Select(q => q.LessonId));
        Assert.Equal([lessons[0].ChapterId, lessons[0].ChapterId, last.ChapterId], list.Quizzes.Select(q => q.ChapterId));
        Assert.Equal((lessons[0].Title, 1, 50), (list.Quizzes[0].Title, list.Quizzes[0].AttemptedLearners, list.Quizzes[0].AverageScorePercent));
        // The last chapter has a quiz, but nobody took it.
        var chapter = Assert.Single(list.Chapters);
        Assert.Equal((lessons[0].ChapterId, 3, 6, 50, 2), (chapter.ChapterId, chapter.CorrectCount, chapter.TotalCount, chapter.CorrectPercent, chapter.AttemptedLearners));
        Assert.Equal(list.Quizzes[0].ChapterTitle, chapter.Title);

        await TakeAsync(db, Linh, third, 5, "AB");
        Assert.Equal([chapter.ChapterId, last.ChapterId], (await ListAsync(db)).Chapters.Select(c => c.ChapterId));
    }

    // One question

    [Fact]
    public async Task ABlankAnswer_IsWrong_AndNoOptionGetsIt()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 1);
        await TakeAsync(db, Learner, quiz, 1, "-");
        await TakeAsync(db, Minh, quiz, 2, "C");
        await TakeAsync(db, Linh, quiz, 3, "A");

        var question = (await ResultAsync(db)).Questions[0];

        Assert.Equal("2/3 wrong, 1 blank, A1 B0 C1 D0, 0 gone", Counts(question));
        Assert.Equal((66, false), (question.WrongPercent, question.HasEditedAnswers));
        Assert.Equal(["A"], question.Answers);
        Assert.Empty(question.WrongAnswers);
    }

    [Fact]
    public async Task AnEditedQuestion_KeepsItsAnswers_SaysSo_AndCountsWhatIsNoLongerAnOption()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 2);
        await TakeAsync(db, Learner, quiz, 1, "AA");
        await TakeAsync(db, Minh, quiz, 2, "BA");
        await TakeAsync(db, Linh, quiz, 3, "-A");
        // Dated before the attempts, so only the grade tells.
        quiz.Questions[0].Options = ["B", "C"];
        quiz.Questions[0].Answers = ["B"];
        await db.SaveChangesAsync();

        var questions = (await ResultAsync(db)).Questions;

        Assert.Equal("2/3 wrong, 1 blank, B1 C0, 1 gone", Counts(questions[0]));
        Assert.Equal([true, false], questions.Select(q => q.HasEditedAnswers));
    }

    [Fact]
    public async Task AQuestionSavedAfterOneOfTheAttempts_IsEdited_AlsoWhenEveryGradeStillHolds()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 1);
        var early = await TakeAsync(db, Learner, quiz, 1, "A");
        await TakeAsync(db, Minh, quiz, 2, "A");
        quiz.Questions[0].Explanation = "new";
        await db.SaveChangesAsync();
        Assert.False((await ResultAsync(db)).Questions[0].HasEditedAnswers);

        early.CreatedAt = quiz.Questions[0].UpdatedAt!.Value;
        await db.SaveChangesAsync();

        Assert.True((await ResultAsync(db)).Questions[0].HasEditedAnswers);
    }

    [Fact]
    public async Task AnswersToAnotherPrompt_AndToDeletedQuestions_DoNotCount_ButTheScoreStays()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 3);
        await TakeAsync(db, Learner, quiz, 1, "ABA");
        quiz.Questions[0].Prompt = "Another question";
        db.QuizQuestions.Remove(quiz.Questions[2]);
        await db.SaveChangesAsync();
        quiz = await db.Quizzes.Include(q => q.Questions).SingleAsync(q => q.Id == quiz.Id);
        await TakeAsync(db, Minh, quiz, 2, "BA");

        var result = await ResultAsync(db);

        Assert.Equal(["Another question", "Question 2"], result.Questions.Select(q => q.Prompt));
        Assert.Equal(["1/1 wrong, 0 blank, A0 B1 C0 D0, 0 gone", "1/2 wrong, 0 blank, A1 B1 C0 D0, 0 gone"], result.Questions.Select(Counts));
        Assert.Equal([(66, 66), (50, 50)], result.Attempted.Select(a => (a.ScorePercent, a.BestScorePercent)));
        Assert.Equal(58, result.AverageScorePercent);
    }

    [Fact]
    public async Task TypedAnswers_ListTheMostCommonWrongOnes_PutTogetherLikeInGrading()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await QuizAsync(db, Lesson, 1);
        quiz.Questions[0].Type = QuizQuestionType.TypedAnswer;
        quiz.Questions[0].Options = [];
        quiz.Questions[0].Answers = ["went"];
        await db.SaveChangesAsync();
        string[] given = ["goed", "Goed.", "goed", " GOED", "gone", "gone!", "go", "f", "e", "d", "Went.", "", "  "];
        var users = given.Select((_, i) => new User { Email = $"u{i}@example.com", DisplayName = $"U{i}" }).ToList();
        db.Users.AddRange(users);
        await EnrollAsync(db, Course, users.Select(u => u.Id).ToArray());
        for (var i = 0; i < given.Length; i++)
            await AnswerAsync(db, users[i].Id, quiz, i, given[i]);

        var question = (await ResultAsync(db)).Questions[0];

        Assert.Equal((13, 12, 2, 92, 0), (question.AnsweredLearners, question.WrongLearners, question.BlankLearners, question.WrongPercent, question.UnmatchedLearners));
        Assert.Equal([("goed", 4), ("gone", 2), ("d", 1), ("e", 1), ("f", 1)], question.WrongAnswers.Select(a => (a.Text, a.Learners)));
        Assert.Equal(CourseProgressService.MaxWrongAnswers, question.WrongAnswers.Count);
        Assert.Empty(question.Options);
        Assert.False(question.HasEditedAnswers);
    }

    [Fact]
    public async Task NumberAnswers_PutWrongOnesTogetherByValue_AndShowTheMostCommonSpelling()
    {
        await using var db = await TestDb.CreateSeededAsync();
        var quiz = await QuizAsync(db, Lesson, 1);
        quiz.Questions[0].Type = QuizQuestionType.NumberAnswer;
        quiz.Questions[0].Options = [];
        quiz.Questions[0].Answers = ["2"];
        await db.SaveChangesAsync();
        // "1.234" has two meanings, so it is neither 1234 nor 1,234.
        string[] given = ["1/2", "0,5", "0,5", "2/4", "0.5", "1.234", "1.234", "1.234", "1234", "1 234", "1,234", "x", "2,0"];
        var users = given.Select((_, i) => new User { Email = $"u{i}@example.com", DisplayName = $"U{i}" }).ToList();
        db.Users.AddRange(users);
        await EnrollAsync(db, Course, users.Select(u => u.Id).ToArray());
        for (var i = 0; i < given.Length; i++)
            await AnswerAsync(db, users[i].Id, quiz, i, given[i]);

        var question = (await ResultAsync(db)).Questions[0];

        Assert.Equal((13, 12, 0), (question.AnsweredLearners, question.WrongLearners, question.UnmatchedLearners));
        Assert.Equal([("0,5", 5), ("1.234", 3)], question.WrongAnswers.Take(2).Select(a => (a.Text, a.Learners)));
        Assert.Equal([1, 1, 2], question.WrongAnswers.Skip(2).Select(a => a.Learners).Order());
        Assert.Equal(QuizQuestionType.NumberAnswer, question.Type);
        Assert.False(question.HasEditedAnswers);
    }

    [Fact]
    public async Task Questions_ComeInOrder_WithEverythingToShowThem_AndEachPassageOnce()
    {
        await using var db = await ClassAsync();
        var language = await TestDb.AddLanguageAsync(db);
        (await db.Courses.SingleAsync(c => c.Id == Course)).LanguageId = language.Id;
        var quiz = await QuizAsync(db, Lesson, 4);
        var b = new QuizPassage { QuizId = quiz.Id, Content = "Content B" };
        var a = new QuizPassage { QuizId = quiz.Id, Title = "Title A", Content = "Content A", Source = "Source A" };
        db.QuizPassages.AddRange(b, a, new QuizPassage { QuizId = quiz.Id, Content = "Without questions" });
        quiz.Questions[0].OrderIndex = 9;
        (quiz.Questions[1].PassageId, quiz.Questions[2].PassageId, quiz.Questions[3].PassageId) = (a.Id, a.Id, b.Id);
        (quiz.Questions[1].Explanation, quiz.Questions[1].AudioText, quiz.Questions[1].WordText) = ("because", "audio", "word");
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var result = await ResultAsync(db);

        Assert.Equal("zh", result.Language!.Code);
        Assert.Equal([("Question 2", a.Id), ("Question 3", a.Id), ("Question 4", b.Id), ("Question 1", (Guid?)null)], result.Questions.Select(q => (q.Prompt, q.PassageId)));
        var first = result.Questions[0];
        Assert.Equal((QuizQuestionType.SingleChoice, "because", "audio", "word"), (first.Type, first.Explanation, first.AudioText, first.WordText));
        Assert.Equal([new(a.Id, "Title A", "Content A", "Source A"), new(b.Id, null, "Content B", null)], result.Passages);
    }

    // The same numbers everywhere

    [Fact]
    public async Task EveryNumber_IsTheSumOfWhatThePagesOfTheLearnersSay()
    {
        await using var db = await ClassAsync();
        var quiz = await QuizAsync(db, Lesson, 6);
        var random = new Random(7);
        var minute = 0;
        foreach (var user in new[] { Learner, Minh, Linh, Learner, Minh, Learner })
            await TakeAsync(db, user, quiz, minute++, string.Concat(Enumerable.Range(0, 6).Select(_ => "AAB-C"[random.Next(5)])));
        quiz.Questions[1].Answers = ["B"];
        quiz.Questions[2].Prompt = "Another question";
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var result = await ResultAsync(db);

        var item = Assert.Single((await ListAsync(db)).Quizzes);
        Assert.Equal((result.AttemptedLearners, result.PassedLearners, result.AverageScorePercent), (item.AttemptedLearners, item.PassedLearners, item.AverageScorePercent));
        var attempts = new List<LearnerAttemptResponse>();
        foreach (var row in result.Attempted)
        {
            var lesson = (await Service(db).GetLearnerAsync(Course, row.UserId, Ct)).Lessons.Single(l => l.LessonId == Lesson);
            Assert.Equal(
                (lesson.LatestAttemptId, lesson.LatestScorePercent, lesson.BestScorePercent, lesson.AttemptCount, lesson.LatestAttemptAt),
                (row.LatestAttemptId, row.ScorePercent, row.BestScorePercent, row.AttemptCount, row.SubmittedAt));
            var attempt = await Service(db).GetAttemptAsync(Course, row.UserId, row.LatestAttemptId, Ct);
            Assert.True(attempt.Attempt.IsLatest);
            Assert.Equal(attempt.Attempt.Passed, row.Passed);
            attempts.Add(attempt);
        }
        Assert.Equal(3, attempts.Count);
        Assert.Equal(attempts.Count(a => a.Attempt.Passed), result.PassedLearners);
        foreach (var question in result.Questions)
        {
            var answers = attempts.SelectMany(a => a.Answers).Where(a => a.Prompt == question.Prompt).ToList();
            Assert.Equal(
                (answers.Count, answers.Count(a => !a.IsCorrect), answers.Count(a => a.GivenAnswer == " "), answers.Any(a => a.QuestionState == QuestionState.Edited)),
                (question.AnsweredLearners, question.WrongLearners, question.BlankLearners, question.HasEditedAnswers));
            Assert.All(question.Options, o => Assert.Equal(answers.Count(a => a.GivenAnswer == o.Text), o.Learners));
        }
        Assert.Equal([3, 3, 0, 3, 3, 3], result.Questions.Select(q => q.AnsweredLearners));
        Assert.True(result.Questions[1].HasEditedAnswers);
    }
}
