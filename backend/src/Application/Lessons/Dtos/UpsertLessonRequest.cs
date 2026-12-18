namespace CodeForge.Application.Lessons.Dtos;

public record UpsertLessonRequest(Guid ChapterId, string Title, string? ContentMarkdown, string? VideoUrl,
    Guid? ProblemId, int OrderIndex);
