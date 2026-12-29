// LỊCH SỬ THAY ĐỔI
// 2026-12-29: Admin đặt lại mật khẩu, xóa tài khoản, xem số khóa của mỗi người; tự đổi mật khẩu; đăng nhập và đổi vai trò không ghi đè lần đổi mật khẩu vừa xong
// 2026-12-26: đăng ký, đăng nhập và GetMeAsync trả lựa chọn dạng chữ
// 2026-12-23: NormalizeEmail thành internal để AdminBootstrapper dùng lại
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using System.Data.Common;
using Llm.Application.Abstractions;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Llm.Application.Common.Exceptions;
using Llm.Application.Lessons;
using Llm.Application.Users;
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

        return new AuthResponse(
            tokens.Create(user), UserResponse.From(user) with { WordForms = new Dictionary<string, WordForm>() });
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
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                // The password was changed, or the account deleted, after it was read: this one is not valid any more.
                throw new UnauthorizedException(ErrorMessages.InvalidCredentials);
            }
        }

        var response = await UserProfileService.FindUserAsync(db, user.Id, ct)
            ?? throw new UnauthorizedException(ErrorMessages.InvalidCredentials);
        return new AuthResponse(tokens.Create(user), response);
    }

    public async Task<UserResponse> GetMeAsync(CancellationToken ct)
    {
        var id = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        // A valid token for a deleted user is treated as "not logged in" so the frontend signs out.
        return await UserProfileService.FindUserAsync(db, id, ct)
            ?? throw new UnauthorizedException(ErrorMessages.UserNotFound);
    }

    /// <summary>
    /// The caller chooses a new password. Every token from before stops working, so the answer has a new one.
    /// A wrong current password is a 400: the frontend takes a 401 as the end of the session.
    /// </summary>
    public async Task<AuthResponse> ChangeMyPasswordAsync(ChangePasswordRequest request, CancellationToken ct)
    {
        var id = currentUser.Id ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        var user = await db.Users.FindAsync([id], ct) ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);

        var (currentPassword, newPassword) = (request.CurrentPassword!, request.NewPassword!); // Checked by the validator.
        if (hasher.VerifyHashedPassword(user, user.PasswordHash, currentPassword) == PasswordVerificationResult.Failed)
            throw new BadRequestException(ErrorMessages.CurrentPasswordWrong);
        if (newPassword == currentPassword)
            throw new BadRequestException(ErrorMessages.NewPasswordSame);
        if (user.Role == UserRole.Admin && newPassword.Length < AdminBootstrapper.MinPasswordLength)
            throw new BadRequestException(
                string.Format(ErrorMessages.AdminPasswordTooShortFormat, AdminBootstrapper.MinPasswordLength));

        SetPassword(user, newPassword);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw await db.Users.AnyAsync(u => u.Id == id, ct)
                ? new ConflictException(ErrorMessages.PasswordChangeConflict)
                : new UnauthorizedException(ErrorMessages.NotLoggedIn);
        }

        var response = await UserProfileService.FindUserAsync(db, id, ct)
            ?? throw new UnauthorizedException(ErrorMessages.NotLoggedIn);
        return new AuthResponse(tokens.Create(user), response);
    }

    public async Task<IReadOnlyList<UserListItem>> GetUsersAsync(CancellationToken ct)
    {
        EnsureAdmin();
        return await db.Users.AsNoTracking().OrderBy(u => u.DisplayName).ThenBy(u => u.Id)
            .Select(u => new UserListItem(
                u.Id, u.Email, u.DisplayName, u.Role, u.CreatedAt, db.Courses.Count(c => c.OwnerId == u.Id)))
            .ToListAsync(ct);
    }

    public async Task<UserResponse> UpdateRoleAsync(Guid id, UpdateUserRoleRequest request, CancellationToken ct)
    {
        EnsureAdmin();
        if (request.Role is not (UserRole.Learner or UserRole.Author))
            throw new BadRequestException("Chỉ có thể cấp hoặc thu quyền Tác giả.");

        var role = request.Role.Value;
        return UserResponse.From(await ChangeUserAsync(id, ErrorMessages.AdminRoleFixed, user => user.Role = role, ct));
    }

    /// <summary>For someone who forgot it. Signs them out everywhere.</summary>
    public async Task ResetPasswordAsync(Guid id, ResetPasswordRequest request, CancellationToken ct)
    {
        EnsureAdmin();
        var password = request.Password!; // Checked by ResetPasswordRequestValidator.
        await ChangeUserAsync(id, ErrorMessages.AdminPasswordFixed, user => SetPassword(user, password), ct);
    }

    /// <summary>
    /// Deletes the account and, by cascade in the database, everything the person did. Their courses go to the calling
    /// Admin, because deleting a course would delete the work of its learners.
    /// </summary>
    public async Task DeleteUserAsync(Guid id, CancellationToken ct)
    {
        EnsureAdmin();
        var adminId = currentUser.Id!.Value;

        for (var isRetry = false; ; isRetry = true)
        {
            var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id, ct)
                ?? throw new NotFoundException(ErrorMessages.UserNotFound);
            if (user.Role == UserRole.Admin)
                throw new ForbiddenException(ErrorMessages.AdminNotDeletable);

            // By owner, not by role: someone who is no longer an Author still owns their courses.
            foreach (var course in await db.Courses.Where(c => c.OwnerId == id).ToListAsync(ct))
                course.OwnerId = adminId;
            db.Users.Remove(user);

            try
            {
                // One save is one transaction: the courses move and the account goes, or nothing changes.
                await db.SaveRetryingDeadlockAsync(ct);
                return;
            }
            // The person changed the password or created a course (owner_id is Restrict), or a course was deleted.
            catch (DbUpdateException error) when (
                error is DbUpdateConcurrencyException || error.GetBaseException() is DbException { SqlState: "23503" })
            {
                if (isRetry)
                    throw new ConflictException(ErrorMessages.UserDeleteConflict);
                foreach (var entry in error.Entries)
                    await entry.ReloadAsync(ct);
            }
        }
    }

    /// <summary>Changes an account that is not an Admin.</summary>
    private async Task<User> ChangeUserAsync(Guid id, string adminMessage, Action<User> change, CancellationToken ct)
    {
        while (true)
        {
            var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id, ct)
                ?? throw new NotFoundException(ErrorMessages.UserNotFound);
            if (user.Role == UserRole.Admin)
                throw new ForbiddenException(adminMessage);

            change(user);
            try
            {
                await db.SaveChangesAsync(ct);
                return user;
            }
            catch (DbUpdateConcurrencyException error)
            {
                // Someone else changed the password first. Each round one change gets through, so this ends.
                await error.Entries.Single().ReloadAsync(ct);
            }
        }
    }

    private void SetPassword(User user, string password)
    {
        user.PasswordHash = hasher.HashPassword(user, password);
        user.SessionVersion++;
    }

    private void EnsureAdmin()
    {
        if (!currentUser.IsAdmin)
            throw new ForbiddenException(ErrorMessages.NoPermission);
    }

    internal static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
