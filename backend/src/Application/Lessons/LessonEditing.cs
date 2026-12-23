// LỊCH SỬ THAY ĐỔI
// 2026-12-23: bài học bị xóa trong lúc lưu thì trả 404 (SaveLessonPartAsync, ConflictUnlessDeletedAsync)
// 2026-12-23: tạo file

using System.Data.Common;
using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Lessons;

/// <summary>Shared by the services that edit a lesson and what belongs to it.</summary>
internal static class LessonEditing
{
    public static async Task EnsureCanEditLessonAsync(
        this IAppDbContext db, ICurrentUser user, Guid lessonId, CancellationToken ct)
    {
        user.RequireEditor();
        var ownerId = await db.Lessons.Where(l => l.Id == lessonId).Select(l => (Guid?)l.Chapter.Course.OwnerId)
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.LessonNotFound);
        user.EnsureCanEdit(ownerId);
    }

    /// <summary>
    /// Saves something that belongs to a lesson. A change made by someone else since it was read is a 409, and a lesson
    /// deleted meanwhile a 404. Other database errors, such as a unique index, are left to the caller.
    /// </summary>
    public static async Task SaveLessonPartAsync(
        this IAppDbContext db, Guid lessonId, string conflictMessage, CancellationToken ct)
    {
        try
        {
            await db.SaveRetryingDeadlockAsync(ct);
        }
        catch (DbUpdateException error)
        {
            var known = await db.ConflictUnlessDeletedAsync(lessonId, conflictMessage, ct);
            if (known is NotFoundException || error is DbUpdateConcurrencyException)
                throw known;
            throw;
        }
    }

    /// <summary>The error for a version that no longer matches: the lesson may be gone together with what was edited.</summary>
    public static async Task<Exception> ConflictUnlessDeletedAsync(
        this IAppDbContext db, Guid lessonId, string conflictMessage, CancellationToken ct) =>
        await db.Lessons.AnyAsync(l => l.Id == lessonId, ct)
            ? new ConflictException(conflictMessage)
            : new NotFoundException(ErrorMessages.LessonNotFound);

    /// <summary>
    /// Saves, once more after a PostgreSQL deadlock (deadlock_detected). Two editors can block each other: EF writes
    /// questions and words before the row with the version, and deleting a lesson locks it before its words.
    /// This save was rolled back and the other one goes on, so trying again sees its result.
    /// </summary>
    public static async Task SaveRetryingDeadlockAsync(this IAppDbContext db, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        // The base exception, because Npgsql wraps a deadlock once more than other errors.
        catch (Exception error) when (error.GetBaseException() is DbException { SqlState: "40P01" })
        {
            await db.SaveChangesAsync(ct);
        }
    }
}
