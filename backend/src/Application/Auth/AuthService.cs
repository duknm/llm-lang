// LỊCH SỬ THAY ĐỔI
// 2026-12-23: NormalizeEmail thành internal để AdminBootstrapper dùng lại
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Abstractions;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Domain.Entities;
using Llm.Domain.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Auth;

public class AuthService(
    IAppDbContext db,
    IPasswordHasher<User> hasher,
    JwtTokenGenerator tokens,
    ICurrentUser currentUser)
{
    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken ct)
    {
        var email = NormalizeEmail(request.Email);
        if (await db.Users.AnyAsync(u => u.Email == email, ct))
            throw new ConflictException(ErrorMessages.EmailAlreadyUsed);

        var displayName = string.IsNullOrWhiteSpace(request.DisplayName)
            ? email.Split('@')[0]
            : request.DisplayName.Trim();

        var user = new User { Email = email, DisplayName = displayName, Role = UserRole.Learner };
        user.PasswordHash = hasher.HashPassword(user, request.Password);

        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            if (await db.Users.AnyAsync(u => u.Email == email, ct))
                throw new ConflictException(ErrorMessages.EmailAlreadyUsed);
            throw;
        }

        return new AuthResponse(tokens.Create(user), UserResponse.From(user));
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var email = NormalizeEmail(request.Email);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is null)
            throw new UnauthorizedException(ErrorMessages.InvalidCredentials);

        var result = hasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (result == PasswordVerificationResult.Failed)
            throw new UnauthorizedException(ErrorMessages.InvalidCredentials);

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = hasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
        }

        return new AuthResponse(tokens.Create(user), UserResponse.From(user));
    }

    public async Task<UserResponse> GetMeAsync(CancellationToken ct)
    {
        var id = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == id)
            .Select(u => new UserResponse(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt))
            .FirstOrDefaultAsync(ct);

        // A valid token for a deleted user is treated as "not logged in" so the frontend signs out.
        return user ?? throw new UnauthorizedException(ErrorMessages.UserNotFound);
    }

    public async Task<IReadOnlyList<UserResponse>> GetUsersAsync(CancellationToken ct)
    {
        EnsureAdmin();
        return await db.Users.AsNoTracking().OrderBy(u => u.DisplayName).ThenBy(u => u.Id)
            .Select(u => new UserResponse(u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt)).ToListAsync(ct);
    }

    public async Task<UserResponse> UpdateRoleAsync(Guid id, UpdateUserRoleRequest request, CancellationToken ct)
    {
        EnsureAdmin();
        if (request.Role is not (UserRole.Learner or UserRole.Author))
            throw new BadRequestException("Chỉ có thể cấp hoặc thu quyền Tác giả.");

        var user = await db.Users.FindAsync([id], ct) ?? throw new NotFoundException(ErrorMessages.UserNotFound);
        if (user.Role == UserRole.Admin)
            throw new ForbiddenException("Không thể thay đổi vai trò của Quản trị viên.");

        user.Role = request.Role.Value;
        await db.SaveChangesAsync(ct);
        return UserResponse.From(user);
    }

    private void EnsureAdmin()
    {
        if (!currentUser.IsAdmin)
            throw new ForbiddenException(ErrorMessages.NoPermission);
    }

    internal static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
