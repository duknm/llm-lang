// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ thống kê bài nộp và bài đã giải; hồ sơ còn tài khoản và khóa đang học (kèm tiến độ)

using Llm.Application.Abstractions;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Courses;
using Llm.Application.Users.Dtos;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Users;

/// <summary>Data for the logged-in user's profile page.</summary>
public class UserProfileService(IAppDbContext db, ICurrentUser currentUser, CourseService courses)
{
    public async Task<UserProfileResponse> GetMyProfileAsync(CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new UserResponse(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt))
            .FirstOrDefaultAsync(ct)
            // Same as GET /api/auth/me: a valid token for a deleted user means "not logged in".
            ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        // Learners who studied before the enroll endpoint existed have progress but no Enrollment row.
        var enrolledCourses = (await courses.GetPublishedAsync(ct))
            .Where(c => c.IsEnrolled || c.CompletedLessons > 0)
            .ToList();

        return new UserProfileResponse(user, enrolledCourses);
    }
}
