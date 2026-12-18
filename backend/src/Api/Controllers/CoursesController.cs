// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Courses;
using Llm.Application.Courses.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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
}
