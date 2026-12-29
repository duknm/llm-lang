// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Courses.Dtos;
using Llm.Application.Quizzes.Dtos;
using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Assignments.Dtos;

/// <summary>
/// How the learners of one assignment are doing. The numbers are about all of them, also when the lists hold fewer people
/// (see CourseProgressService.MaxLearners).
/// </summary>
/// <param name="Learners">Those who are overdue first, then waiting, late and in time.</param>
/// <param name="JoinedAfterDue">In the class, but not among the learners unless they get a due time of their own.</param>
public record AssignmentResultsResponse(
    LanguageResponse? Language,
    int LearnerCount,
    int SubmittedLearners,
    int LateLearners,
    int OverdueLearners,
    int PassedLearners,
    int? AverageScorePercent,
    int? HighestScorePercent,
    int? LowestScorePercent,
    IReadOnlyList<AssignmentLearnerItem> Learners,
    IReadOnlyList<LearnerRef> JoinedAfterDue,
    IReadOnlyList<QuestionStatsItem> Questions,
    IReadOnlyList<QuizPassageResponse> Passages);
