using CodeForge.Application.Common;
using CodeForge.Application.Submissions;
using CodeForge.Application.Submissions.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/submissions")]
public class SubmissionsController(SubmissionService submissions) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<SubmissionSummaryResponse>> List([FromQuery] SubmissionQuery query, CancellationToken ct) =>
        submissions.ListAsync(query, ct);

    [HttpPost]
    [EnableRateLimiting("submit-code")]
    public async Task<ActionResult<SubmissionCreatedResponse>> Create([FromBody] CreateSubmissionRequest request, CancellationToken ct)
    {
        var result = await submissions.CreateAsync(request, ct);
        return AcceptedAtAction(nameof(Get), new { id = result.Id }, result);
    }

    [HttpGet("{id:guid}")]
    public Task<SubmissionDetailResponse> Get(Guid id, CancellationToken ct) =>
        submissions.GetAsync(id, ct);
}
