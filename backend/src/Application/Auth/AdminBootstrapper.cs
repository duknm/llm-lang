// LỊCH SỬ THAY ĐỔI
// 2026-12-23: cảnh báo khi chỉ đặt một biến Bootstrap; không crash khi instance khác vừa tạo Admin
// 2026-12-23: tạo file, tạo Admin đầu tiên từ Bootstrap:AdminEmail / Bootstrap:AdminPassword

using Llm.Application.Abstractions;
using Llm.Application.Auth.Dtos;
using Llm.Application.Auth.Validators;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Llm.Application.Auth;

/// <summary>
/// Creates the first Admin from configuration when the database has none.
/// Never logs the configured email or password.
/// </summary>
public class AdminBootstrapper(
    IAppDbContext db,
    IPasswordHasher<User> hasher,
    IConfiguration config,
    ILogger<AdminBootstrapper> logger)
{
    public const string EmailKey = "Bootstrap:AdminEmail";
    public const string PasswordKey = "Bootstrap:AdminPassword";
    public const int MinPasswordLength = 12;

    public async Task EnsureAdminAsync(CancellationToken ct)
    {
        var configuredEmail = config[EmailKey];
        var password = config[PasswordKey];
        if (string.IsNullOrEmpty(configuredEmail) && string.IsNullOrEmpty(password))
            return;

        // Checked before validating: once an admin exists, leftover or removed variables are not a problem.
        if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin, ct))
            return;

        if (string.IsNullOrWhiteSpace(configuredEmail) || string.IsNullOrWhiteSpace(password))
        {
            logger.LogWarning("First admin not created: set both {EmailKey} and {PasswordKey}.", EmailKey, PasswordKey);
            return;
        }

        var email = AuthService.NormalizeEmail(configuredEmail);
        var shape = new RegisterRequestValidator().Validate(new RegisterRequest(email, password, null));
        if (!shape.IsValid || password.Length < MinPasswordLength)
        {
            logger.LogWarning(
                "First admin not created: {EmailKey} must be a valid email and {PasswordKey} must have {Min} to 100 characters.",
                EmailKey, PasswordKey, MinPasswordLength);
            return;
        }

        // Registration is open, so this account may belong to someone else. Promoting it would hand them Admin.
        if (await db.Users.AnyAsync(u => u.Email == email, ct))
        {
            logger.LogWarning(
                "First admin not created: {EmailKey} already belongs to a non-admin account. Configure a different email.",
                EmailKey);
            return;
        }

        var admin = new User { Email = email, DisplayName = "Quản trị viên", Role = UserRole.Admin };
        admin.PasswordHash = hasher.HashPassword(admin, password);
        db.Users.Add(admin);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another instance starting at the same time may have won the race. Anything else is a real error.
            if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin, ct))
            {
                logger.LogInformation("First admin not created: another instance already created an admin.");
                return;
            }

            if (await db.Users.AnyAsync(u => u.Email == email, ct))
            {
                logger.LogWarning("First admin not created: {EmailKey} was just taken by a non-admin account.", EmailKey);
                return;
            }

            throw;
        }

        logger.LogInformation("Created the first admin account from configuration.");
    }
}
