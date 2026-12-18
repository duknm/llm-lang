using CodeForge.Application.Comments;
using CodeForge.Application.Comments.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CodeForge.Api.Controllers;

[ApiController]
[Route("api")]
public class CommentsController(CommentService comments) : ControllerBase
{
    [HttpGet("problems/{code}/comments")]
    public Task<IReadOnlyList<ProblemCommentResponse>> List(string code, CancellationToken ct) =>
        comments.ListAsync(code, ct);

    [Authorize]
    [EnableRateLimiting("comment")]
    [HttpPost("problems/{code}/comments")]
    public async Task<ActionResult<ProblemCommentResponse>> Create(string code, CreateCommentRequest request, CancellationToken ct)
    {
        var comment = await comments.CreateAsync(code, request, ct);
        return Created($"/api/problems/{Uri.EscapeDataString(code)}/comments", comment);
    }

    [Authorize]
    [HttpDelete("comments/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await comments.DeleteAsync(id, ct);
        return NoContent();
    }
}
