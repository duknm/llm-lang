// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm đặt lại mật khẩu và xóa tài khoản; danh sách có số khóa của mỗi người
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Auth;
using Llm.Application.Auth.Dtos;
using Llm.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/users")]
public class AdminUsersController(AuthService auth) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<UserListItem>> List(CancellationToken ct) =>
        auth.GetUsersAsync(ct);

    [HttpPut("{id:guid}/role")]
    public Task<UserResponse> UpdateRole(Guid id, UpdateUserRoleRequest request, CancellationToken ct) =>
        auth.UpdateRoleAsync(id, request, ct);

    [HttpPut("{id:guid}/password")]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest request, CancellationToken ct)
    {
        await auth.ResetPasswordAsync(id, request, ct);
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await auth.DeleteUserAsync(id, ct);
        return NoContent();
    }
}
