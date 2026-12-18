// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Common;
using Llm.Application.Dashboard;
using Llm.Application.Dashboard.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Author + "," + Roles.Admin)]
[Route("api/manage")]
public class ManageStatsController(ManageStatsService stats) : ControllerBase
{
    [HttpGet("stats")]
    public Task<ManageStatsResponse> Get(CancellationToken ct) =>
        stats.GetAsync(ct);
}
