// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm SessionVersion
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

public class User : Entity
{
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public UserRole Role { get; set; } = UserRole.Learner;

    /// <summary>
    /// A token only works while it carries this number. Raise it with every change of the password: that signs out
    /// everywhere, and tells apart two changes at the same time (concurrency token).
    /// </summary>
    public int SessionVersion { get; set; }
}
