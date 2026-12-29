// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Auth.Dtos;

/// <summary>One account in the list of the Admin. Matches `AdminUser` in frontend/src/types/api.ts.</summary>
/// <param name="CourseCount">Courses this user owns, whatever the role is now.</param>
public record UserListItem(
    Guid Id, string Email, string DisplayName, UserRole Role, DateTime CreatedAt, int CourseCount);
