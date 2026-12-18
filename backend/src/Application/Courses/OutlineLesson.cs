namespace CodeForge.Application.Courses;

/// <summary>One lesson in a course's flat, ordered lesson list (chapter order, then lesson order).</summary>
public record OutlineLesson(
    Guid Id,
    Guid ChapterId,
    string Title,
    string? VideoUrl,
    Guid? ProblemId,
    string? ProblemCode,
    string? ProblemTitle,
    int OrderIndex);
