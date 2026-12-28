// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm bài đọc và giới hạn thời gian
// 2026-12-23: thêm Version
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>
/// The whole quiz: questions are stored in the order given, and questions left out are deleted.
/// Version is the one that was loaded, or null to create the quiz.
/// Passages is null only when sent by a page older than passages and time limits.
/// </summary>
public record UpsertQuizRequest(
    IReadOnlyList<UpsertQuizQuestionRequest> Questions,
    int PassPercent = 80,
    int? Version = null,
    IReadOnlyList<UpsertQuizPassageRequest>? Passages = null,
    int? TimeLimitMinutes = null);
