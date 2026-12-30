// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Assignments;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Common;
using Llm.Application.Quizzes;
using Llm.Application.Quizzes.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Author + "," + Roles.Admin)]
[Route("api/manage")]
public class ManageAssignmentsController(AssignmentManageService assignments, QuizManageService quizzes) : ControllerBase
{
    [HttpGet("courses/{courseId:guid}/assignments")]
    public Task<IReadOnlyList<AssignmentItem>> List(Guid courseId, CancellationToken ct) =>
        assignments.ListAsync(courseId, ct);

    [HttpPost("courses/{courseId:guid}/assignments")]
    public async Task<ActionResult<AssignmentResponse>> Create(Guid courseId, UpsertAssignmentRequest request, CancellationToken ct)
    {
        var assignment = await assignments.CreateAsync(courseId, request, ct);
        return CreatedAtAction(nameof(Get), new { id = assignment.Id }, assignment);
    }

    [HttpGet("assignments/{id:guid}")]
    public Task<AssignmentResponse> Get(Guid id, CancellationToken ct) =>
        assignments.GetAsync(id, ct);

    [HttpPut("assignments/{id:guid}")]
    public Task<AssignmentResponse> Update(Guid id, UpsertAssignmentRequest request, CancellationToken ct) =>
        assignments.UpdateAsync(id, request, ct);

    [HttpDelete("assignments/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await assignments.DeleteAsync(id, ct);
        return NoContent();
    }

    [HttpPost("assignments/{id:guid}/assign")]
    public Task<AssignmentResponse> Assign(Guid id, CancellationToken ct) =>
        assignments.AssignAsync(id, ct);

    [HttpPut("assignments/{id:guid}/learners/{userId:guid}/due")]
    public async Task<IActionResult> SetDue(Guid id, Guid userId, SetDueRequest request, CancellationToken ct)
    {
        await assignments.SetDueAsync(id, userId, request.DueAt, ct);
        return NoContent();
    }

    [HttpDelete("assignments/{id:guid}/learners/{userId:guid}/due")]
    public async Task<IActionResult> RemoveDue(Guid id, Guid userId, CancellationToken ct)
    {
        await assignments.SetDueAsync(id, userId, null, ct);
        return NoContent();
    }

    [HttpGet("assignments/{id:guid}/quiz")]
    public Task<ManageQuizResponse> GetQuiz(Guid id, CancellationToken ct) =>
        quizzes.GetOfAssignmentAsync(id, ct);

    [HttpPut("assignments/{id:guid}/quiz")]
    public Task<ManageQuizResponse> SaveQuiz(Guid id, UpsertQuizRequest request, CancellationToken ct) =>
        quizzes.SaveOfAssignmentAsync(id, request, ct);

    [HttpGet("assignments/{id:guid}/results")]
    public Task<AssignmentResultsResponse> Results(Guid id, CancellationToken ct) =>
        assignments.GetResultsAsync(id, ct);
}
