using CodeForge.Domain.Enums;

namespace CodeForge.Application.Abstractions;

/// <summary>The caller, read from the JWT. Id is null for anonymous requests.</summary>
public interface ICurrentUser
{
    Guid? Id { get; }
    UserRole? Role { get; }
    bool IsAuthenticated => Id.HasValue;
    bool IsAdmin => Role == UserRole.Admin;
}
