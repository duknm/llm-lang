// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm bài đọc
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>Passages holds each one that the answers point to once, in the order of the answers.</summary>
public record LearnerAttemptResponse(
    LanguageResponse? Language,
    LearnerAttemptItem Attempt,
    IReadOnlyList<LearnerAnswerItem> Answers,
    IReadOnlyList<LearnerAttemptPassageResponse> Passages);
