using CodeForge.Application.Common;
using CodeForge.Application.Dashboard;
using CodeForge.Application.Dashboard.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Author + "," + Roles.Admin)]
[Route("api/manage")]
public class ManageStatsController(ManageStatsService stats) : ControllerBase
{
    [HttpGet("stats")]
    public Task<ManageStatsResponse> Get(CancellationToken ct) =>
        stats.GetAsync(ct);
}
