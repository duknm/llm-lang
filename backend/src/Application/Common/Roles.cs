using CodeForge.Domain.Enums;

namespace CodeForge.Application.Common;

/// <summary>Role names as constants, for [Authorize(Roles = ...)] and the JWT "role" claim.</summary>
public static class Roles
{
    public const string Learner = nameof(UserRole.Learner);
    public const string Author = nameof(UserRole.Author);
    public const string Admin = nameof(UserRole.Admin);
}
