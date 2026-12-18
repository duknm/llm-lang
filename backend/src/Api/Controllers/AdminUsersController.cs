// LỊCH SỬ THAY ĐỔI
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
    public Task<IReadOnlyList<UserResponse>> List(CancellationToken ct) =>
        auth.GetUsersAsync(ct);

    [HttpPut("{id:guid}/role")]
    public Task<UserResponse> UpdateRole(Guid id, UpdateUserRoleRequest request, CancellationToken ct) =>
        auth.UpdateRoleAsync(id, request, ct);
}
