using CodeForge.Application.Common;
using CodeForge.Application.Leaderboard;
using CodeForge.Application.Leaderboard.Dtos;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

[ApiController]
[Route("api/leaderboard")]
public class LeaderboardController(LeaderboardService leaderboard) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<LeaderboardEntry>> GetAll([FromQuery] PageQuery query, CancellationToken ct) =>
        leaderboard.GetAsync(query, ct);
}
