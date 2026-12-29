// LỊCH SỬ THAY ĐỔI
// 2026-12-29: LessonId null là bài tập về nhà
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// LessonId is null for homework, and LessonTitle is then the title of the assignment.
/// IsLatest: the learner's latest attempt at that quiz, the one that decides what they are weak at.
/// </summary>
public record LearnerAttemptItem(
    Guid Id,
    Guid? LessonId,
    string LessonTitle,
    DateTime SubmittedAt,
    int CorrectCount,
    int TotalCount,
    int ScorePercent,
    bool Passed,
    bool IsLatest);
