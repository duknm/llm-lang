// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Assignments;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Quizzes.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/assignments")]
public class AssignmentsController(AssignmentService assignments) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<MyAssignmentResponse>> List(CancellationToken ct) =>
        assignments.ListAsync(ct);

    [HttpGet("{id:guid}")]
    public Task<MyAssignmentResponse> Get(Guid id, CancellationToken ct) =>
        assignments.GetAsync(id, ct);

    [HttpGet("{id:guid}/quiz")]
    public Task<QuizResponse> GetQuiz(Guid id, CancellationToken ct) =>
        assignments.GetQuizAsync(id, ct);

    [HttpPost("{id:guid}/quiz/attempts")]
    public Task<QuizAttemptResponse> SubmitQuiz(Guid id, SubmitQuizRequest request, CancellationToken ct) =>
        assignments.SubmitAsync(id, request, ct);

    [HttpGet("{id:guid}/result")]
    public Task<MyAssignmentResultResponse> Result(Guid id, CancellationToken ct) =>
        assignments.GetResultAsync(id, ct);
}
