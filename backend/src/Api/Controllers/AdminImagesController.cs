// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, danh sách hình đang dùng

using Llm.Application.Common;
using Llm.Application.Images;
using Llm.Application.Images.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/images")]
public class AdminImagesController(ImageService images) : ControllerBase
{
    /// <summary>For frontend/functions/images, which passes on the token of the Admin.</summary>
    [HttpGet("used")]
    public Task<UsedImagesResponse> GetUsed(CancellationToken ct) => images.GetUsedAsync(ct);
}
