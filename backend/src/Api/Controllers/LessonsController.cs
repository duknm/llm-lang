using CodeForge.Application.Lessons;
using CodeForge.Application.Lessons.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/lessons")]
public class LessonsController(LessonService lessons) : ControllerBase
{
    [HttpGet("{id:guid}")]
    public Task<LessonDetailResponse> Get(Guid id, CancellationToken ct) =>
        lessons.GetAsync(id, ct);

    [HttpPost("{id:guid}/complete")]
    public Task<CompleteLessonResponse> Complete(Guid id, CancellationToken ct) =>
        lessons.CompleteAsync(id, ct);
}
