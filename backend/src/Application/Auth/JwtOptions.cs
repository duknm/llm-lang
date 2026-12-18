namespace CodeForge.Application.Auth;

/// <summary>Bound from the "Jwt" config section. Secret comes from env / user-secrets, never appsettings.json.</summary>
public class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Secret { get; set; } = string.Empty;
    public string Issuer { get; set; } = "codeforge";
    public string Audience { get; set; } = "codeforge";
    public int ExpiryDays { get; set; } = 7;
}
