// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ thống kê bài nộp, ngôn ngữ lập trình, bài đã giải; giữ tài khoản và khóa đang học

using Llm.Application.Auth.Dtos;
using Llm.Application.Courses.Dtos;

namespace Llm.Application.Users.Dtos;

/// <summary>Matches `UserProfileStats` in frontend/src/types/api.ts.</summary>
public record UserProfileResponse(
    UserResponse User,
    IReadOnlyList<CourseListItem> EnrolledCourses);
