using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Auth.Dtos;

/// <summary>Matches `User` in frontend/src/types/api.ts.</summary>
public record UserResponse(Guid Id, string Email, string DisplayName, UserRole Role, DateTime CreatedAt)
{
    public static UserResponse From(User u) => new(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt);
}
