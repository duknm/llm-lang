// LỊCH SỬ THAY ĐỔI
// 2026-12-23: giới hạn số lần đăng nhập / đăng ký theo IP
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Api.RateLimiting;
using Llm.Application.Auth;
using Llm.Application.Auth.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Llm.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService auth) : ControllerBase
{
    [EnableRateLimiting(AuthRateLimiting.RegisterPolicy)]
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request, CancellationToken ct) =>
        Created("/api/auth/me", await auth.RegisterAsync(request, ct));

    [EnableRateLimiting(AuthRateLimiting.LoginPolicy)]
    [HttpPost("login")]
    public Task<AuthResponse> Login(LoginRequest request, CancellationToken ct) =>
        auth.LoginAsync(request, ct);

    [Authorize]
    [HttpGet("me")]
    public Task<UserResponse> Me(CancellationToken ct) =>
        auth.GetMeAsync(ct);
}
