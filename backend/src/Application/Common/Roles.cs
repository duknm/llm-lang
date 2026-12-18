// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Application.Common;

/// <summary>Role names as constants, for [Authorize(Roles = ...)] and the JWT "role" claim.</summary>
public static class Roles
{
    public const string Learner = nameof(UserRole.Learner);
    public const string Author = nameof(UserRole.Author);
    public const string Admin = nameof(UserRole.Admin);
}
