// LỊCH SỬ THAY ĐỔI
// 2026-12-29: token mang số phiên
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using System.Globalization;
using System.Security.Claims;
using System.Text;
using Llm.Domain.Entities;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Llm.Application.Auth;

public class JwtTokenGenerator(IOptions<JwtOptions> options, TimeProvider clock)
{
    /// <summary>Holds <see cref="User.SessionVersion"/>. Tokens from before it existed do not have it, which counts as 0.</summary>
    public const string SessionVersionClaim = "session_version";

    private readonly JwtOptions _options = options.Value;

    public string Create(User user)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.Secret));
        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = _options.Issuer,
            Audience = _options.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = now.AddDays(_options.ExpiryDays),
            Subject = new ClaimsIdentity(
            [
                new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
                new Claim("role", user.Role.ToString()),
                new Claim("name", user.DisplayName),
                new Claim(SessionVersionClaim, user.SessionVersion.ToString(CultureInfo.InvariantCulture), ClaimValueTypes.Integer32),
            ]),
            SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256),
        };
        return new JsonWebTokenHandler().CreateToken(descriptor);
    }
}
