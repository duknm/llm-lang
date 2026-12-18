// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Application.Abstractions;

/// <summary>The caller, read from the JWT. Id is null for anonymous requests.</summary>
public interface ICurrentUser
{
    Guid? Id { get; }
    UserRole? Role { get; }
    bool IsAuthenticated => Id.HasValue;
    bool IsAdmin => Role == UserRole.Admin;
}
