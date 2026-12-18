namespace CodeForge.Application.Courses;

public record LessonNeighbours(int Position, int Total, OutlineLesson? Previous, OutlineLesson? Next);
