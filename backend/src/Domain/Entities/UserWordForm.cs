// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

/// <summary>The written form a user chose for one language. No row means Both.</summary>
public class UserWordForm : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid LanguageId { get; set; }
    public Language Language { get; set; } = null!;
    public WordForm Form { get; set; }
}
