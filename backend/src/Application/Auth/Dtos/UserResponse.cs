// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm WordForms
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Application.Auth.Dtos;

/// <summary>Matches `User` in frontend/src/types/api.ts.</summary>
/// <param name="WordForms">
/// The caller's own choices by language code; a language that is not in it shows both forms. Null in the answers of the
/// Admin API, which are about other users.
/// </param>
public record UserResponse(Guid Id, string Email, string DisplayName, UserRole Role, DateTime CreatedAt,
    IReadOnlyDictionary<string, WordForm>? WordForms = null)
{
    public static UserResponse From(User u) => new(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt);
}
