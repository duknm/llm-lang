// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Mistakes.Dtos;

/// <summary>
/// Total, DueCount and RememberedCount (questions that have left the book) are of the whole book; Items is limited.
/// ServerNow is the moment for which this was worked out.
/// </summary>
public record MistakesResponse(
    int Total, int DueCount, int RememberedCount, DateTime ServerNow,
    IReadOnlyList<MistakeCourseItem> Courses,
    IReadOnlyList<QuizPassageResponse> Passages,
    IReadOnlyList<MistakeItem> Items);
