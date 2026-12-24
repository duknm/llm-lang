// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm GET courses
// 2026-12-23: tạo file

using Llm.Application.Reviews;
using Llm.Application.Reviews.Dtos;
using Llm.Application.Vocabulary.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Llm.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/review-cards")]
public class ReviewCardsController(ReviewService reviews) : ControllerBase
{
    [HttpGet("due")]
    public Task<DueCardsResponse> GetDue([FromQuery] DueCardsQuery query, CancellationToken ct) =>
        reviews.GetDueAsync(query, ct);

    [HttpGet("courses")]
    public Task<IReadOnlyList<ReviewCourseItem>> GetCourses([FromQuery] WordListQuery query, CancellationToken ct) =>
        reviews.GetCoursesAsync(query, ct);

    [HttpPost("{id:guid}/reviews")]
    public Task<ReviewCardResponse> Submit(Guid id, SubmitReviewRequest request, CancellationToken ct) =>
        reviews.SubmitAsync(id, request, ct);
}
