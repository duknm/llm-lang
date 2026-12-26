// LỊCH SỬ THAY ĐỔI
// 2026-12-26: lưu lựa chọn dạng chữ (SetWordFormAsync); FindUserAsync dùng chung với AuthService
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ thống kê bài nộp và bài đã giải; hồ sơ còn tài khoản và khóa đang học (kèm tiến độ)

using Llm.Application.Abstractions;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Users.Dtos;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Users;

/// <summary>The logged-in user's profile page, and what they choose there.</summary>
public class UserProfileService(IAppDbContext db, ICurrentUser currentUser, CourseService courses)
{
    public async Task<UserProfileResponse> GetMyProfileAsync(CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var user = await FindUserAsync(db, userId, ct)
            // Same as GET /api/auth/me: a valid token for a deleted user means "not logged in".
            ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        // Learners who studied before the enroll endpoint existed have progress but no Enrollment row.
        var enrolledCourses = (await courses.GetPublishedAsync(ct))
            .Where(c => c.IsEnrolled || c.CompletedLessons > 0)
            .ToList();

        return new UserProfileResponse(user, enrolledCourses);
    }

    /// <summary>Saves which written form the caller sees in one language. The last save wins.</summary>
    public async Task<UserResponse> SetWordFormAsync(string languageCode, SetWordFormRequest request, CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var form = Enum.Parse<WordForm>(request.Form!); // Checked by SetWordFormRequestValidator.
        var language = await db.Languages.AsNoTracking()
            .Where(l => l.Code == languageCode && l.IsActive)
            .Select(l => new { l.Id, HasForms = l.TextName != null && l.TextAltName != null })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException(ErrorMessages.WordFormLanguageNotFound);
        if (!language.HasForms)
            throw new BadRequestException(ErrorMessages.WordFormUnavailable);

        var saved = db.UserWordForms.Where(f => f.UserId == userId && f.LanguageId == language.Id);
        var row = await saved.SingleOrDefaultAsync(ct);
        var isNew = row is null;
        if (row is null)
        {
            row = new UserWordForm { UserId = userId, LanguageId = language.Id };
            db.UserWordForms.Add(row);
        }
        row.Form = form;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException) when (isNew)
        {
            // A concurrent request inserted the first row: unique (user_id, language_id). Write over it.
            db.UserWordForms.Remove(row); // Never saved, so this only makes EF forget it.
            row = await saved.SingleOrDefaultAsync(ct);
            if (row is null)
                throw;
            row.Form = form;
            await db.SaveChangesAsync(ct);
        }

        return await FindUserAsync(db, userId, ct) ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
    }

    /// <summary>A user with their own choices, or null when the account is gone.</summary>
    internal static async Task<UserResponse?> FindUserAsync(IAppDbContext db, Guid id, CancellationToken ct)
    {
        var found = await db.Users.AsNoTracking()
            .Where(u => u.Id == id)
            .Select(u => new
            {
                User = new UserResponse(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt, null),
                WordForms = db.UserWordForms.Where(f => f.UserId == u.Id)
                    .Select(f => new { f.Language.Code, f.Form }).ToList(),
            })
            .SingleOrDefaultAsync(ct);
        return found is null ? null : found.User with { WordForms = found.WordForms.ToDictionary(f => f.Code, f => f.Form) };
    }
}
