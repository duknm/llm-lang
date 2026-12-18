namespace CodeForge.Application.Courses.Dtos;

public record UpsertChapterRequest(Guid CourseId, string Title, int OrderIndex);
