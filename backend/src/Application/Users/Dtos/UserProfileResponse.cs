// LỊCH SỬ THAY ĐỔI
// 2026-12-18: bỏ thống kê bài nộp, ngôn ngữ lập trình, bài đã giải; giữ tài khoản và khóa đang học

using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Courses.Dtos;

namespace CodeForge.Application.Users.Dtos;

/// <summary>Matches `UserProfileStats` in frontend/src/types/api.ts.</summary>
public record UserProfileResponse(
    UserResponse User,
    IReadOnlyList<CourseListItem> EnrolledCourses);
