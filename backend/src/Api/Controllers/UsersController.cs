using CodeForge.Application.Users;
using CodeForge.Application.Users.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/users")]
public class UsersController(UserProfileService profiles) : ControllerBase
{
    [HttpGet("me/profile")]
    public Task<UserProfileResponse> GetMyProfile(CancellationToken ct) =>
        profiles.GetMyProfileAsync(ct);
}
