// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm PassPercent
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>ScorePercent is rounded down, so a failed attempt never shows the passing score. PassPercent is the one used for grading.</summary>
public record QuizAttemptResponse(
    int CorrectCount, int TotalCount, int ScorePercent, int PassPercent, bool Passed,
    IReadOnlyList<QuizAnswerResult> Results);
