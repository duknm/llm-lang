// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Lessons;
using Llm.Application.Lessons.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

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
