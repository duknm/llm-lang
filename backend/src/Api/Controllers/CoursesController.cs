using CodeForge.Application.Courses;
using CodeForge.Application.Courses.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CodeForge.Api.Controllers;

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
