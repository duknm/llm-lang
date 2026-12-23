// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Quizzes.Dtos;

/// <summary>The quiz as a learner sees it. Language is null when the course has none yet.</summary>
public record QuizResponse(int PassPercent, LanguageResponse? Language, IReadOnlyList<QuizQuestionResponse> Questions);
