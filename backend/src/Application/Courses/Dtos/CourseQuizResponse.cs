// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// One quiz, by the latest attempt of each learner. The numbers are about the whole class, also when Attempted and
/// NotAttempted hold fewer people (see CourseProgressService.MaxLearners). PassPercent is the one of today: whether
/// someone passed was decided when they submitted.
/// </summary>
public record CourseQuizResponse(
    LanguageResponse? Language,
    Guid LessonId,
    string Title,
    int PassPercent,
    int LearnerCount,
    int AttemptedLearners,
    int PassedLearners,
    int? AverageScorePercent,
    int? HighestScorePercent,
    int? LowestScorePercent,
    IReadOnlyList<QuizLearnerItem> Attempted,
    IReadOnlyList<LearnerRef> NotAttempted,
    IReadOnlyList<QuestionStatsItem> Questions,
    IReadOnlyList<QuizPassageResponse> Passages);
