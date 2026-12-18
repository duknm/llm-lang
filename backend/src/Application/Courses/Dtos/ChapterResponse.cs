namespace CodeForge.Application.Courses.Dtos;

/// <summary>Matches `ChapterWithLessons` in frontend/src/types/api.ts.</summary>
public record ChapterResponse(Guid Id, Guid CourseId, string Title, int OrderIndex, IReadOnlyList<LessonListItem> Lessons);
