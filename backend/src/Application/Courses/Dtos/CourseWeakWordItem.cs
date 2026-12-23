// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// One word, or one question when it tests no word, that at least one learner is still weak at.
/// AttemptedLearners and WrongCount cover every attempt; Lessons are those where someone is still weak.
/// </summary>
public record CourseWeakWordItem(
    string Text,
    bool IsQuestion,
    int WeakLearners,
    int AttemptedLearners,
    int WrongCount,
    IReadOnlyList<LessonRef> Lessons);
