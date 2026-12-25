// LỊCH SỬ THAY ĐỔI
// 2026-12-25: thêm POST join: vào khóa bằng mã mời
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Api.RateLimiting;
using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Llm.Api.Controllers;

[ApiController]
[Route("api/courses")]
public class CoursesController(CourseService courses) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<CourseListItem>> GetAll(CancellationToken ct) =>
        courses.GetPublishedAsync(ct);

    [HttpGet("{slug}")]
    public Task<CourseDetailResponse> GetBySlug(string slug, CancellationToken ct) =>
        courses.GetBySlugAsync(slug, ct);

    [Authorize]
    [HttpPost("{slug}/enroll")]
    public Task<EnrollmentResponse> Enroll(string slug, CancellationToken ct) =>
        courses.EnrollAsync(slug, ct);

    [Authorize]
    [EnableRateLimiting(AuthRateLimiting.JoinPolicy)]
    [HttpPost("join")]
    public Task<JoinCourseResponse> Join(JoinCourseRequest request, CancellationToken ct) =>
        courses.JoinAsync(request, ct);
}
