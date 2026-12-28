// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm bài đọc và giới hạn thời gian
// 2026-12-23: thêm Version
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>The whole quiz, answers included. For the course owner and Admin only. Send Version back when saving.</summary>
public record ManageQuizResponse(
    int Version,
    int PassPercent,
    int? TimeLimitMinutes,
    IReadOnlyList<QuizPassageResponse> Passages,
    IReadOnlyList<ManageQuizQuestionResponse> Questions);
