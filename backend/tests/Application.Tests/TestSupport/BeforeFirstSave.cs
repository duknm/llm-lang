// LỊCH SỬ THAY ĐỔI
// 2026-12-28: xóa bài thì xóa cả bài đọc của quiz
// 2026-12-23: thêm DeleteLessonAsync
// 2026-12-23: tạo file (chuyển từ QuizManageServiceTests)

using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace Llm.Application.Tests.TestSupport;

/// <summary>Runs an action just before the first save: another editor's change, or a database error.</summary>
public class BeforeFirstSave(Func<Task> action) : SaveChangesInterceptor
{
    private bool _done;

    /// <summary>
    /// Deletes a lesson with its words and quiz, as the cascade of PostgreSQL does. The in-memory database has no
    /// foreign keys, so pass true to also report the error PostgreSQL gives for rows added to a deleted lesson.
    /// </summary>
    public static async Task DeleteLessonAsync(AppDbContext db, Guid lessonId, bool failForeignKey)
    {
        db.LessonWords.RemoveRange(await db.LessonWords.Where(w => w.LessonId == lessonId).ToListAsync());
        db.LessonWordSets.RemoveRange(await db.LessonWordSets.Where(s => s.LessonId == lessonId).ToListAsync());
        db.QuizPassages.RemoveRange(await db.QuizPassages.Where(p => p.Quiz.LessonId == lessonId).ToListAsync());
        db.Quizzes.RemoveRange(await db.Quizzes.Include(q => q.Questions).Where(q => q.LessonId == lessonId).ToListAsync());
        db.Lessons.Remove(await db.Lessons.SingleAsync(l => l.Id == lessonId));
        await db.SaveChangesAsync();
        if (failForeignKey)
            throw new DbUpdateException("save failed", new PostgresException("test", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (!_done)
        {
            _done = true;
            await action();
        }
        return result;
    }
}
