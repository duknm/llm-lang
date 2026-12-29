// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Courses.Dtos;
using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Assignments.Dtos;

/// <summary>The learner's latest attempt. Until AnswersOpenAt there is only the score: Answers and Passages are empty.</summary>
public record MyAssignmentResultResponse(
    LanguageResponse? Language,
    LearnerAttemptItem Attempt,
    IReadOnlyList<LearnerAnswerItem> Answers,
    IReadOnlyList<LearnerAttemptPassageResponse> Passages,
    DateTime? AnswersOpenAt) : LearnerAttemptResponse(Language, Attempt, Answers, Passages);
