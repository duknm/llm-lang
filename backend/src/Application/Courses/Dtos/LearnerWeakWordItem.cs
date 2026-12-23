// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>WrongCount covers every attempt; Lessons are those where the learner is still weak.</summary>
public record LearnerWeakWordItem(string Text, bool IsQuestion, int WrongCount, IReadOnlyList<LessonRef> Lessons);
