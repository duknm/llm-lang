// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file, sổ câu sai

using Llm.Application.Mistakes;
using Llm.Application.Mistakes.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/mistakes")]
public class MistakesController(MistakeService mistakes) : ControllerBase
{
    [HttpGet]
    public Task<MistakesResponse> Get(CancellationToken ct) => mistakes.GetAsync(ct);

    [HttpGet("summary")]
    public Task<MistakeSummaryResponse> GetSummary(CancellationToken ct) => mistakes.GetSummaryAsync(ct);

    [HttpGet("practice")]
    public Task<MistakesResponse> GetPractice([FromQuery] Guid? courseId, CancellationToken ct) =>
        mistakes.GetPracticeAsync(courseId, ct);

    [HttpPost("{questionId:guid}/answers")]
    public Task<CheckMistakeResponse> Check(Guid questionId, CheckMistakeRequest request, CancellationToken ct) =>
        mistakes.CheckAsync(questionId, request, ct);
}
