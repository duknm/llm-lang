// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm SubmittedAt, IsRepeat, AnswersOpenAt
// 2026-12-23: thêm PassPercent
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>
/// ScorePercent is rounded down, so a failed attempt never shows the passing score. PassPercent is the one of the quiz now:
/// a repeated answer may be older.
/// IsRepeat: this ClientId had already been submitted, at SubmittedAt, and nothing new was graded.
/// AnswersOpenAt: homework that hides its answers until then. Results is empty meanwhile.
/// </summary>
public record QuizAttemptResponse(
    int CorrectCount, int TotalCount, int ScorePercent, int PassPercent, bool Passed,
    IReadOnlyList<QuizAnswerResult> Results,
    DateTime SubmittedAt, bool IsRepeat, DateTime? AnswersOpenAt);
