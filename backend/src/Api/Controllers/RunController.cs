using CodeForge.Application.Judging;
using CodeForge.Application.Judging.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/run")]
public class RunController(RunService runs) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("run-code")]
    public Task<RunCodeResponse> Run([FromBody] RunCodeRequest request, CancellationToken ct) =>
        runs.RunAsync(request, ct);
}
