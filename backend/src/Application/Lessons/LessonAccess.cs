// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Courses;

namespace Llm.Application.Lessons;

/// <summary>Proof that the caller may open the lesson, with the course data loaded to check it.</summary>
public record LessonAccess(Guid UserId, IReadOnlyList<OutlineLesson> Outline, IReadOnlySet<Guid> Completed);
