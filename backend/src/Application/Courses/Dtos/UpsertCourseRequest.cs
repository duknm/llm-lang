using CodeForge.Domain.Enums;

namespace CodeForge.Application.Courses.Dtos;

public record UpsertCourseRequest(string Slug, string Title, string? Description, CourseLevel? Level,
    string? ThumbnailUrl, int OrderIndex, bool SequentialLock);
