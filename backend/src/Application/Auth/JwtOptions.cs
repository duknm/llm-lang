// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.*, Issuer/Audience mặc định thành llm

namespace Llm.Application.Auth;

/// <summary>Bound from the "Jwt" config section. Secret comes from env / user-secrets, never appsettings.json.</summary>
public class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Secret { get; set; } = string.Empty;
    public string Issuer { get; set; } = "llm";
    public string Audience { get; set; } = "llm";
    public int ExpiryDays { get; set; } = 7;
}
