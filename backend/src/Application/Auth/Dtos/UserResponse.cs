// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Auth.Dtos;

/// <summary>Matches `User` in frontend/src/types/api.ts.</summary>
public record UserResponse(Guid Id, string Email, string DisplayName, UserRole Role, DateTime CreatedAt)
{
    public static UserResponse From(User u) => new(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt);
}
