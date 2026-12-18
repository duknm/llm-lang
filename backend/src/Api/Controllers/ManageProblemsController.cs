using CodeForge.Application.Common;
using CodeForge.Application.Common.Exceptions;
using CodeForge.Application.Problems;
using CodeForge.Application.Problems.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CodeForge.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Author + "," + Roles.Admin)]
[Route("api/manage/problems")]
public class ManageProblemsController(ProblemManageService problems) : ControllerBase
{
    /// <summary>Room for the multipart headers around a 10 MB file; the service enforces the 10 MB file limit itself.</summary>
    private const long UploadRequestLimit = TestZipReader.MaxFileBytes + 1024 * 1024;

    [HttpGet]
    public Task<IReadOnlyList<ManageProblemDetailResponse>> List(CancellationToken ct) =>
        problems.ListAsync(ct);

    [HttpPost]
    public async Task<IActionResult> Create(UpsertProblemRequest request, CancellationToken ct)
    {
        var id = await problems.SaveAsync(null, request, ct);
        return Created($"/api/manage/problems/{id}", new { id });
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, UpsertProblemRequest request, CancellationToken ct)
    {
        await problems.SaveAsync(id, request, ct);
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await problems.DeleteAsync(id, ct);
        return NoContent();
    }

    /// <summary>
    /// The memory buffer threshold covers the whole request, so the upload is never buffered to a temp file on disk.
    /// </summary>
    [HttpPost("{id:guid}/tests")]
    [RequestSizeLimit(UploadRequestLimit)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadRequestLimit, MemoryBufferThreshold = (int)UploadRequestLimit)]
    public async Task<ImportTestsResponse> ImportTests(Guid id, IFormFile? file, CancellationToken ct)
    {
        if (file is null)
            throw new BadRequestException("Vui lòng chọn file .zip để tải lên.");
        await using var content = file.OpenReadStream();
        return await problems.ImportTestsAsync(id, file.FileName, content, ct);
    }

    [HttpPost("{id:guid}/validate")]
    [EnableRateLimiting("submit-code")]
    public Task<ValidateSolutionResponse> Validate(Guid id, ValidateSolutionRequest request, CancellationToken ct) =>
        problems.ValidateAsync(id, request, ct);
}
