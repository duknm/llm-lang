// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>One lesson of the course for one learner. The scores are null before the first attempt.</summary>
public record LearnerLessonItem(
    Guid LessonId,
    string Title,
    string ChapterTitle,
    bool IsCompleted,
    bool HasQuiz,
    int AttemptCount,
    int? BestScorePercent,
    int? LatestScorePercent,
    DateTime? LatestAttemptAt,
    Guid? LatestAttemptId);
