// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm ClientId
// 2026-12-23: tạo file

namespace Llm.Application.Quizzes.Dtos;

/// <summary>
/// Must contain every question of the quiz; a question left blank has an empty answer.
/// ClientId is the code of this try, made by the browser: sending it again gives the first result back. Null from an older page.
/// </summary>
public record SubmitQuizRequest(IReadOnlyList<SubmitQuizAnswer> Answers, Guid? ClientId = null);
