using CodeForge.Application.Common;
using CodeForge.Application.Problems;
using CodeForge.Application.Problems.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

[ApiController]
[Route("api/problems")]
public class ProblemsController(ProblemService problems) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<ProblemListItem>> GetAll([FromQuery] ProblemQuery query, CancellationToken ct) =>
        problems.GetPublicAsync(query, ct);

    [Authorize]
    [HttpGet("{code}")]
    public Task<ProblemDetailResponse> GetByCode(string code, [FromQuery] Guid? lessonId, CancellationToken ct) =>
        problems.GetByCodeAsync(code, lessonId, ct);

    [Authorize]
    [HttpGet("{code}/editorial")]
    public Task<ProblemEditorialResponse> GetEditorial(string code, CancellationToken ct) =>
        problems.GetEditorialAsync(code, ct);
}
