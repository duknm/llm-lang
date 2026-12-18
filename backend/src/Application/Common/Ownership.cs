// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Abstractions;
using Llm.Application.Common.Exceptions;
using Llm.Domain.Enums;

namespace Llm.Application.Common;

public static class Ownership
{
    /// <summary>Admin can edit everything; others only what they own.</summary>
    public static bool CanEdit(this ICurrentUser user, Guid ownerId) =>
        user.IsAdmin || (user.Role == UserRole.Author && user.Id == ownerId);

    /// <summary>Management endpoints are for Author and Admin only. Returns the caller's id.</summary>
    public static Guid RequireEditor(this ICurrentUser user)
    {
        var id = user.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        if (user.Role is not (UserRole.Author or UserRole.Admin))
            throw new ForbiddenException(ErrorMessages.NoPermission);
        return id;
    }

    public static void EnsureCanEdit(this ICurrentUser user, Guid ownerId)
    {
        if (!user.CanEdit(ownerId))
            throw new ForbiddenException(ErrorMessages.NoPermission);
    }
}
