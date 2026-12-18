using CodeForge.Application.Auth;
using CodeForge.Application.Auth.Dtos;
using CodeForge.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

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
