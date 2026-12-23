// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>WeakTotal and AttemptTotal may be more than the number of items returned.</summary>
public record LearnerProgressResponse(
    string CourseTitle,
    LanguageResponse? Language,
    CourseLearnerResponse Learner,
    IReadOnlyList<LearnerLessonItem> Lessons,
    int WeakTotal,
    IReadOnlyList<LearnerWeakWordItem> WeakWords,
    int AttemptTotal,
    IReadOnlyList<LearnerAttemptItem> RecentAttempts);
