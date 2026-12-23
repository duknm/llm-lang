// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm Version
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>
/// The whole quiz: questions are stored in the order given, and questions left out are deleted.
/// Version is the one that was loaded, or null to create the quiz.
/// </summary>
public record UpsertQuizRequest(
    IReadOnlyList<UpsertQuizQuestionRequest> Questions, int PassPercent = 80, int? Version = null);
