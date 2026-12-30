// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, lớp học dùng chung cho các test bài tập về nhà

using Llm.Application.Assignments;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Lessons;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Tests.TestSupport;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Llm.Application.Tests.Assignments;

/// <summary>
/// The C++ course of Author with Learner, Minh and Linh, who joined ten days ago. Its first lesson has a quiz of three
/// questions with a passage; "A" is right. Every call has a context of its own, like a request.
/// </summary>
public class HomeworkClass
{
    public static readonly Guid CourseId = SeedIds.CppCourse;
    public static readonly Guid LessonId = SeedIds.CppLesson1;
    public static readonly Guid Learner = SeedIds.Learner;
    public static readonly Guid Minh = Guid.Parse("10000000-0000-0000-0000-000000000004");
    public static readonly Guid Linh = Guid.Parse("10000000-0000-0000-0000-000000000005");
    private static readonly CancellationToken Ct = CancellationToken.None;

    private DbContextOptions<AppDbContext> _options = null!;

    public FixedClock Clock { get; } = new(new DateTimeOffset(2027, 1, 10, 12, 0, 0, TimeSpan.Zero));
    public DateTime Now => Clock.Now.UtcDateTime;

    /// <summary>The due time of every assignment, unless a test says otherwise.</summary>
    public DateTime Due { get; } = new(2027, 1, 12, 14, 0, 0, DateTimeKind.Utc);

    public static async Task<HomeworkClass> CreateAsync()
    {
        var homework = new HomeworkClass { _options = (await TestDb.SeededOptionsAsync()).Options };
        await using var db = homework.Db();
        db.Enrollments.RemoveRange(await db.Enrollments.ToListAsync());
        db.LessonProgress.RemoveRange(await db.LessonProgress.ToListAsync());
        await db.SaveChangesAsync();
        foreach (var userId in new[] { Learner, Minh, Linh })
            await homework.EnrollAsync(userId, homework.Now.AddDays(-10));
        await new QuizManageService(db, FakeCurrentUser.Author).SaveAsync(LessonId, QuizInput("LessonPrompt"), Ct);
        return homework;
    }

    public static UpsertQuizRequest QuizInput(string prompt, int? version = null) => new(
        Enumerable.Range(1, 3).Select(i => new UpsertQuizQuestionRequest(
            null, QuizQuestionType.SingleChoice, $"{prompt} {i}", null, ["A", "B", "C"], ["A"], $"SecretExplanation{i}", $"SecretWord{i}",
            i < 3 ? 0 : null)).ToList(),
        50, version, [new UpsertQuizPassageRequest(null, "Title", "Passage", "Source")], 15);

    public AppDbContext Db(params IInterceptor[] interceptors) =>
        new(new DbContextOptionsBuilder<AppDbContext>(_options).AddInterceptors(interceptors).Options, Clock);

    /// <summary>Saves at another time than the services see.</summary>
    public AppDbContext DbAt(DateTimeOffset now) => new(_options, new FixedClock(now));

    public AssignmentService Student(AppDbContext db, Guid userId)
    {
        var user = new FakeCurrentUser(userId, UserRole.Learner);
        return new AssignmentService(db, user, new QuizService(db, new LessonService(db, user), Clock), Clock);
    }

    public AssignmentManageService Teacher(AppDbContext db, FakeCurrentUser? user = null) => new(db, user ?? FakeCurrentUser.Author, Clock);

    public UpsertAssignmentRequest Form() => new("Homework", "Line 1\nLine 2", Due, null, false, false, true, null, LessonId);

    /// <summary>Gives a copy of the quiz of the lesson.</summary>
    public async Task<Guid> GiveAsync(Func<UpsertAssignmentRequest, UpsertAssignmentRequest>? change = null)
    {
        await using var db = Db();
        return (await Teacher(db).CreateAsync(CourseId, change?.Invoke(Form()) ?? Form(), Ct)).Id;
    }

    public async Task<MyAssignmentResponse> GetAsync(Guid id, Guid userId)
    {
        await using var db = Db();
        return await Student(db, userId).GetAsync(id, Ct);
    }

    public async Task<QuizResponse> QuizAsync(Guid id, Guid userId)
    {
        await using var db = Db();
        return await Student(db, userId).GetQuizAsync(id, Ct);
    }

    public async Task<MyAssignmentResultResponse> ResultAsync(Guid id, Guid userId)
    {
        await using var db = Db();
        return await Student(db, userId).GetResultAsync(id, Ct);
    }

    /// <summary>One letter for each question.</summary>
    public async Task<QuizAttemptResponse> SubmitAsync(
        Guid id, Guid userId, string answers = "AAA", Guid? code = null, params IInterceptor[] interceptors)
    {
        await using var db = Db(interceptors);
        return await Student(db, userId).SubmitAsync(id, await AnswersAsync(id, answers, code), Ct);
    }

    public async Task<SubmitQuizRequest> AnswersAsync(Guid id, string answers, Guid? code)
    {
        await using var db = Db();
        var questionIds = await db.QuizQuestions.Where(q => q.Quiz.AssignmentId == id).OrderBy(q => q.OrderIndex).Select(q => q.Id).ToListAsync();
        return new SubmitQuizRequest(questionIds.Select((q, i) => new SubmitQuizAnswer(q, answers[i].ToString())).ToList(), code);
    }

    public async Task<AssignmentResultsResponse> ResultsAsync(Guid id)
    {
        await using var db = Db();
        return await Teacher(db).GetResultsAsync(id, Ct);
    }

    public async Task<AssignmentItem> ItemAsync(Guid id)
    {
        await using var db = Db();
        return (await Teacher(db).ListAsync(CourseId, Ct)).Single(a => a.Id == id);
    }

    public async Task SetDueAsync(Guid id, Guid userId, DateTime? due)
    {
        await using var db = Db();
        await Teacher(db).SetDueAsync(id, userId, due, Ct);
    }

    /// <summary>With null, the form as it was loaded.</summary>
    public async Task<AssignmentResponse> EditAsync(Guid id, Func<UpsertAssignmentRequest, UpsertAssignmentRequest>? change = null)
    {
        await using var db = Db();
        var loaded = await Teacher(db).GetAsync(id, Ct);
        var form = new UpsertAssignmentRequest(
            loaded.Title, loaded.Note, loaded.DueAt, loaded.MaxAttempts, loaded.AllowLate, loaded.ShowAnswersAfterDue,
            loaded.IsForWholeClass, loaded.LearnerIds, null, loaded.Version);
        return await Teacher(db).UpdateAsync(id, change?.Invoke(form) ?? form, Ct);
    }

    public async Task EnrollAsync(Guid userId, DateTime at)
    {
        await using var db = Db();
        db.Enrollments.Add(new Enrollment { UserId = userId, CourseId = HomeworkClass.CourseId, CreatedAt = at });
        await db.SaveChangesAsync();
    }

    public async Task LeaveAsync(Guid userId)
    {
        await using var db = Db();
        db.Enrollments.RemoveRange(await db.Enrollments.Where(e => e.UserId == userId).ToListAsync());
        await db.SaveChangesAsync();
    }
}
