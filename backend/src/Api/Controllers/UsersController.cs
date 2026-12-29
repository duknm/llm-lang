// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm API tự đổi mật khẩu
// 2026-12-26: thêm API lưu lựa chọn dạng chữ
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Api.RateLimiting;
using Llm.Application.Auth;
using Llm.Application.Auth.Dtos;
using Llm.Application.Users;
using Llm.Application.Users.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/users")]
public class UsersController(UserProfileService profiles, AuthService auth) : ControllerBase
{
    [HttpGet("me/profile")]
    public Task<UserProfileResponse> GetMyProfile(CancellationToken ct) =>
        profiles.GetMyProfileAsync(ct);

    [HttpPut("me/word-forms/{languageCode}")]
    public Task<UserResponse> SetWordForm(string languageCode, SetWordFormRequest request, CancellationToken ct) =>
        profiles.SetWordFormAsync(languageCode, request, ct);

    [EnableRateLimiting(AuthRateLimiting.ChangePasswordPolicy)]
    [HttpPut("me/password")]
    public Task<AuthResponse> ChangePassword(ChangePasswordRequest request, CancellationToken ct) =>
        auth.ChangeMyPasswordAsync(request, ct);
}
