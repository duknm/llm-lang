// LỊCH SỬ THAY ĐỔI
// 2026-12-30: sửa chú thích: khóa có thể không gắn ngôn ngữ
// 2026-12-28: thêm bài đọc và giới hạn thời gian
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>The quiz as a learner sees it. Language is null when the course has none.</summary>
public record QuizResponse(
    int PassPercent,
    int? TimeLimitMinutes,
    LanguageResponse? Language,
    IReadOnlyList<QuizPassageResponse> Passages,
    IReadOnlyList<QuizQuestionResponse> Questions);
