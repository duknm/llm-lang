// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Courses.Dtos;

public record LearnerAttemptResponse(
    LanguageResponse? Language, LearnerAttemptItem Attempt, IReadOnlyList<LearnerAnswerItem> Answers);
