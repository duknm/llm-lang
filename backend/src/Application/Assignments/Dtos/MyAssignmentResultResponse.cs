// LỊCH SỬ THAY ĐỔI
// 2026-12-30: trả thêm serverNow, cùng thời điểm dùng để xét quy tắc
// 2026-12-29: tạo file

using Llm.Application.Courses.Dtos;
using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Assignments.Dtos;

/// <summary>The learner's latest attempt. Until AnswersOpenAt there is only the score: Answers and Passages are empty.</summary>
/// <param name="ServerNow">See MyAssignmentResponse.</param>
public record MyAssignmentResultResponse(
    LanguageResponse? Language,
    LearnerAttemptItem Attempt,
    IReadOnlyList<LearnerAnswerItem> Answers,
    IReadOnlyList<LearnerAttemptPassageResponse> Passages,
    DateTime? AnswersOpenAt,
    DateTime ServerNow) : LearnerAttemptResponse(Language, Attempt, Answers, Passages);
