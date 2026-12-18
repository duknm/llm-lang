// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using System.Security.Claims;
using Llm.Application.Abstractions;
using Llm.Domain.Enums;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Llm.Api.Auth;

/// <summary>Reads the caller's identity and current role from the authenticated principal.</summary>
public class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal =>
        accessor.HttpContext?.User is { Identity.IsAuthenticated: true } user ? user : null;

    public Guid? Id =>
        Guid.TryParse(Principal?.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : null;

    public UserRole? Role =>
        Enum.TryParse<UserRole>(Principal?.FindFirstValue("role"), out var role) ? role : null;

    public static async Task RefreshRoleAsync(TokenValidatedContext context)
    {
        if (context.Principal?.Identity is not ClaimsIdentity identity ||
            !Guid.TryParse(identity.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var id))
        {
            context.Fail("Invalid account identifier.");
            return;
        }

        var db = context.HttpContext.RequestServices.GetRequiredService<IAppDbContext>();
        var role = await db.Users.AsNoTracking().Where(u => u.Id == id)
            .Select(u => (UserRole?)u.Role).SingleOrDefaultAsync(context.HttpContext.RequestAborted);
        if (role is null)
        {
            context.Fail("Account no longer exists.");
            return;
        }

        foreach (var claim in identity.FindAll(identity.RoleClaimType).ToArray())
            identity.RemoveClaim(claim);
        identity.AddClaim(new Claim(identity.RoleClaimType, role.Value.ToString()));
    }
}
