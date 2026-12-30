// LỊCH SỬ THAY ĐỔI
// 2026-12-29: soạn được cả đề của bài tập về nhà; chép quiz (ReadCopyAsync)
// 2026-12-28: tách Apply để nhập chương từ file dùng chung
// 2026-12-28: lưu bài đọc và giới hạn thời gian; trang soạn bản cũ không xóa được chúng
// 2026-12-23: bài học bị xóa trong lúc lưu hoặc xóa quiz trả 404 thay vì 500 / 409
// 2026-12-23: lưu WordText; chuyển kiểm tra quyền và lưu lại khi deadlock sang LessonEditing
// 2026-12-23: kiểm tra Version khi lưu; sửa hoặc xóa đụng nhau trả 409
// 2026-12-23: tạo file

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Quizzes.Dtos;
using Llm.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Quizzes;

/// <summary>Editing the quiz of a lesson or the questions of an assignment, for the course owner and Admin.</summary>
public class QuizManageService(IAppDbContext db, ICurrentUser user)
{
    public async Task<ManageQuizResponse> GetAsync(Guid lessonId, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        return await GetAsync(QuizOwner.Lesson(lessonId), ct);
    }

    public async Task<ManageQuizResponse> GetOfAssignmentAsync(Guid assignmentId, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, assignmentId, ct);
        return await GetAsync(QuizOwner.Assignment(assignmentId), ct);
    }

    private async Task<ManageQuizResponse> GetAsync(QuizOwner owner, CancellationToken ct) =>
        ToResponse(await db.Quizzes.AsNoTracking().Include(q => q.Questions).ThenInclude(q => q.Passage)
            .SingleOrDefaultAsync(owner.HasQuiz, ct) ?? throw new NotFoundException(owner.QuizNotFoundMessage));

    public async Task<ManageQuizResponse> SaveAsync(Guid lessonId, UpsertQuizRequest request, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        return await SaveAsync(
            QuizOwner.Lesson(lessonId), db.Lessons.Where(l => l.Id == lessonId), ErrorMessages.LessonNotFound, request, ct);
    }

    public async Task<ManageQuizResponse> SaveOfAssignmentAsync(Guid assignmentId, UpsertQuizRequest request, CancellationToken ct)
    {
        await db.EnsureCanEditAssignmentAsync(user, assignmentId, ct);
        return await SaveAsync(
            QuizOwner.Assignment(assignmentId), db.Assignments.Where(a => a.Id == assignmentId), ErrorMessages.AssignmentNotFound,
            request, ct);
    }

    /// <summary>Questions and passages keep their row when they have an id, so earlier attempts stay linked to the questions.</summary>
    private async Task<ManageQuizResponse> SaveAsync<T>(
        QuizOwner owner, IQueryable<T> parent, string parentNotFound, UpsertQuizRequest request, CancellationToken ct)
    {
        var quizzes = db.Quizzes.Where(owner.HasQuiz);
        // Not through the questions, to also find those left without any by an API that does not know passages.
        // And before the quiz: whatever is saved between the two reads then shows as another version.
        var oldPassages = await db.QuizPassages.Where(p => quizzes.Any(q => q.Id == p.QuizId)).ToListAsync(ct);
        var stored = await quizzes.Include(q => q.Questions).SingleOrDefaultAsync(ct);
        // Also true when the quiz to create already exists, or the quiz to edit is gone.
        if (stored?.Version != request.Version)
            throw await LessonEditing.ConflictUnlessDeletedAsync(parent, parentNotFound, ErrorMessages.QuizEditConflict, ct);

        // An editor page opened before passages existed would delete them without a word.
        if (request.Passages is null && (oldPassages.Count > 0 || stored?.TimeLimitMinutes is not null))
            throw new ConflictException(ErrorMessages.QuizEditorOutdated);

        var quiz = stored ?? db.Quizzes.Add(owner.NewQuiz()).Entity;
        Apply(db, quiz, oldPassages, request);

        try
        {
            await db.SavePartAsync(parent, parentNotFound, ErrorMessages.QuizEditConflict, ct);
        }
        catch (DbUpdateException)
        {
            // Another tab created the quiz first: a unique index. Or it deleted a passage that got a question here:
            // the foreign key fails before the version is compared.
            var current = await quizzes.AsNoTracking()
                .Select(q => new { q.Id, q.Version }).FirstOrDefaultAsync(ct);
            if (current?.Id != stored?.Id || current?.Version != request.Version)
                throw new ConflictException(ErrorMessages.QuizEditConflict);
            throw;
        }

        // Not read again: a later save by someone else would come back with their version.
        return ToResponse(quiz);
    }

    /// <summary>
    /// Puts the request into the quiz, a stored one or one just added, and raises its version. Does not save: importing
    /// chapters adds many quizzes at once. oldPassages are all those the quiz has in the database.
    /// </summary>
    internal static void Apply(IAppDbContext db, Quiz quiz, List<QuizPassage> oldPassages, UpsertQuizRequest request)
    {
        var existing = quiz.Questions.ToDictionary(q => q.Id);
        if (request.Questions.Any(q => q.Id is { } id && !existing.ContainsKey(id)))
            throw new BadRequestException(ErrorMessages.QuizQuestionUnknown);
        var passageInputs = request.Passages ?? [];
        if (passageInputs.Any(p => p.Id is { } id && oldPassages.All(old => old.Id != id)))
            throw new BadRequestException(ErrorMessages.QuizPassageUnknown);

        quiz.PassPercent = request.PassPercent;
        quiz.TimeLimitMinutes = request.TimeLimitMinutes;
        quiz.Version++;

        var passages = passageInputs.Select(input =>
        {
            var passage = oldPassages.Find(p => p.Id == input.Id);
            if (passage is null)
            {
                passage = new QuizPassage { QuizId = quiz.Id };
                db.QuizPassages.Add(passage);
            }
            passage.Title = QuizGrading.CleanOptional(input.Title);
            passage.Content = QuizGrading.Clean(input.Content);
            passage.Source = QuizGrading.CleanOptional(input.Source);
            return passage;
        }).ToList();

        for (var i = 0; i < request.Questions.Count; i++)
        {
            var input = request.Questions[i];
            QuizQuestion question;
            if (input.Id is { } id)
            {
                existing.Remove(id, out question!);
            }
            else
            {
                // Added through the DbSet: ids are set in code, so EF would take a row found in quiz.Questions for an old one.
                question = new QuizQuestion { QuizId = quiz.Id };
                db.QuizQuestions.Add(question);
            }

            question.Passage = input.PassageIndex is { } index ? passages[index] : null;
            question.PassageId = question.Passage?.Id;
            question.OrderIndex = i + 1;
            question.Type = input.Type!.Value;
            question.Prompt = QuizGrading.Clean(input.Prompt);
            question.AudioText = QuizGrading.CleanOptional(input.AudioText);
            question.Options = CleanAll(input.Options);
            question.Answers = CleanAll(input.Answers);
            question.Explanation = QuizGrading.CleanOptional(input.Explanation);
            question.WordText = QuizGrading.CleanOptional(input.WordText);
        }
        db.QuizQuestions.RemoveRange(existing.Values);
        db.QuizPassages.RemoveRange(oldPassages.Except(passages));
    }

    /// <summary>Also deletes the attempts. Lessons already completed stay completed.</summary>
    public async Task DeleteAsync(Guid lessonId, CancellationToken ct)
    {
        await db.EnsureCanEditLessonAsync(user, lessonId, ct);
        db.Quizzes.Remove(await db.Quizzes.Include(q => q.Questions).SingleOrDefaultAsync(q => q.LessonId == lessonId, ct)
            ?? throw new NotFoundException(ErrorMessages.QuizNotFound));
        await db.SavePartAsync(
            db.Lessons.Where(l => l.Id == lessonId), ErrorMessages.LessonNotFound, ErrorMessages.QuizEditConflict, ct);
    }

    /// <summary>The quiz of a lesson of this course as a request for a new one: the same content, without any id.</summary>
    internal static async Task<UpsertQuizRequest?> ReadCopyAsync(IAppDbContext db, Guid courseId, Guid lessonId, CancellationToken ct)
    {
        var source = await db.Quizzes.AsNoTracking().Include(q => q.Questions).ThenInclude(q => q.Passage)
            .SingleOrDefaultAsync(q => q.LessonId == lessonId && q.Lesson!.Chapter.CourseId == courseId, ct);
        if (source is null)
            return null;
        var quiz = ToResponse(source);
        var passageIds = quiz.Passages.Select(p => p.Id).ToList();
        return new UpsertQuizRequest(
            quiz.Questions
                .Select(q => new UpsertQuizQuestionRequest(
                    null, q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation, q.WordText,
                    q.PassageId is { } id ? passageIds.IndexOf(id) : null))
                .ToList(),
            quiz.PassPercent,
            null,
            quiz.Passages.Select(p => new UpsertQuizPassageRequest(null, p.Title, p.Content, p.Source)).ToList(),
            quiz.TimeLimitMinutes);
    }

    private static ManageQuizResponse ToResponse(Quiz quiz) => new(
        quiz.Version,
        quiz.PassPercent,
        quiz.TimeLimitMinutes,
        quiz.Questions.OrderBy(q => q.OrderIndex).Select(q => q.Passage).OfType<QuizPassage>().DistinctBy(p => p.Id)
            .Select(p => new QuizPassageResponse(p.Id, p.Title, p.Content, p.Source))
            .ToList(),
        quiz.Questions.OrderBy(q => q.OrderIndex)
            .Select(q => new ManageQuizQuestionResponse(
                q.Id, q.Type, q.Prompt, q.AudioText, q.Options, q.Answers, q.Explanation, q.WordText, q.PassageId))
            .ToList());

    private static List<string> CleanAll(IReadOnlyList<string>? values) => values?.Select(QuizGrading.Clean).ToList() ?? [];
}
