// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đánh dấu xong bị lỗi thì chỉ bỏ qua khi dòng tiến độ đã có
// 2026-12-28: tóm tắt quiz có giới hạn thời gian
// 2026-12-26: dùng LanguageResponse.From
// 2026-12-25: bài của khóa Private trả 404 cho người chưa ghi danh
// 2026-12-23: GetAsync trả thêm ngôn ngữ và từ của bài
// 2026-12-23: gom kiểm tra quyền vào RequireAccessAsync; bài có quiz không tự đánh dấu xong; trả tóm tắt quiz
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bài học luôn tính xong khi người học tự đánh dấu; bỏ nhánh bài tập / bài nộp AC

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Lessons.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Lessons;

/// <summary>Lesson reading and manual completion. Callers must be logged in.</summary>
public class LessonService(IAppDbContext db, ICurrentUser currentUser)
{
    public async Task<LessonDetailResponse> GetAsync(Guid id, CancellationToken ct)
    {
        var access = await RequireAccessAsync(id, ct);
        var neighbours = CourseOutline.FindNeighbours(access.Outline, id);
        return await db.Lessons.AsNoTracking()
            .Where(l => l.Id == id)
            .Select(l => new LessonDetailResponse
            {
                Id = l.Id,
                ChapterId = l.ChapterId,
                CourseId = l.Chapter.CourseId,
                CourseSlug = l.Chapter.Course.Slug,
                CourseTitle = l.Chapter.Course.Title,
                ChapterTitle = l.Chapter.Title,
                Title = l.Title,
                ContentMarkdown = l.ContentMarkdown,
                VideoUrl = l.VideoUrl,
                OrderIndex = l.OrderIndex,
                Quiz = l.Quiz == null ? null : new LessonQuizResponse(
                    l.Quiz.Questions.Count,
                    l.Quiz.PassPercent,
                    // Integer division: rounded down, like QuizGrading.ScorePercent.
                    db.QuizAttempts.Where(a => a.QuizId == l.Quiz.Id && a.UserId == access.UserId)
                        .Max(a => (int?)(a.CorrectCount * 100 / a.TotalCount)),
                    l.Quiz.TimeLimitMinutes),
                Language = l.Chapter.Course.Language == null ? null : LanguageResponse.From(l.Chapter.Course.Language),
                Words = l.Words.OrderBy(w => w.OrderIndex)
                    .Select(w => new LessonWordResponse(w.Text, w.TextAlt, w.Reading, w.MeaningVi, w.Example))
                    .ToList(),
                IsCompleted = access.Completed.Contains(id),
                LessonPosition = neighbours.Position,
                TotalCourseLessons = neighbours.Total,
                PrevLessonId = neighbours.Previous == null ? null : neighbours.Previous.Id,
                PrevLessonTitle = neighbours.Previous == null ? null : neighbours.Previous.Title,
                NextLessonId = neighbours.Next == null ? null : neighbours.Next.Id,
                NextLessonTitle = neighbours.Next == null ? null : neighbours.Next.Title,
            })
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
    }

    /// <summary>
    /// The learner marks a lesson without a quiz as done: writes one LessonProgress row (idempotent).
    /// A lesson with a quiz is only completed by passing it (QuizService).
    /// </summary>
    public async Task<CompleteLessonResponse> CompleteAsync(Guid id, CancellationToken ct)
    {
        var access = await RequireAccessAsync(id, ct);
        if (access.Completed.Contains(id))
            return new CompleteLessonResponse(true);
        if (await db.Quizzes.AnyAsync(q => q.LessonId == id, ct))
            throw new ConflictException(ErrorMessages.LessonRequiresQuiz);

        db.LessonProgress.Add(new LessonProgress { UserId = access.UserId, LessonId = id });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Fine when a concurrent request (double click) inserted the same row first: unique (user_id, lesson_id).
            if (!await db.LessonProgress.AnyAsync(p => p.UserId == access.UserId && p.LessonId == id, ct))
                throw;
        }

        return new CompleteLessonResponse(true);
    }

    /// <summary>
    /// The only access check for a lesson and its quiz: 404 for a draft course, or a private one without enrollment;
    /// 403 when not enrolled in a public course, or still locked.
    /// The course owner and Admin skip enrollment and locking.
    /// </summary>
    internal async Task<LessonAccess> RequireAccessAsync(Guid id, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var lesson = await db.Lessons.AsNoTracking()
            .Where(l => l.Id == id)
            .Select(l => new
            {
                l.Chapter.CourseId, l.Chapter.Course.Status, l.Chapter.Course.Visibility, l.Chapter.Course.OwnerId,
                l.Chapter.Course.SequentialLock,
            })
            .FirstOrDefaultAsync(ct);

        var canEdit = lesson is not null && currentUser.CanEdit(lesson.OwnerId);
        if (lesson is null || (lesson.Status != CourseStatus.Published && !canEdit))
            throw new NotFoundException(ErrorMessages.LessonNotFound);
        if (!canEdit && !await db.Enrollments.AnyAsync(e => e.UserId == userId && e.CourseId == lesson.CourseId, ct))
        {
            throw lesson.Visibility == CourseVisibility.Private
                ? new NotFoundException(ErrorMessages.LessonNotFound)
                : new ForbiddenException(ErrorMessages.CourseNotEnrolled);
        }

        var outline = await CourseOutline.GetLessonsAsync(db, lesson.CourseId, ct);
        var completed = await CourseOutline.GetCompletedLessonIdsAsync(db, userId, outline, ct);
        if (lesson.SequentialLock && !canEdit)
            EnsureUnlocked(outline, CourseOutline.FindNeighbours(outline, id).Position, completed);

        return new LessonAccess(userId, outline, completed);
    }

    private static void EnsureUnlocked(IReadOnlyList<OutlineLesson> outline, int position, IReadOnlySet<Guid> completed)
    {
        var blockedBy = outline.Take(position - 1).FirstOrDefault(lesson => !completed.Contains(lesson.Id));
        if (blockedBy is not null)
            throw new ForbiddenException(string.Format(ErrorMessages.LessonLockedFormat, blockedBy.Title));
    }
}
