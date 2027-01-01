// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm NextDueAt
// 2026-12-31: tạo file

using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Mistakes.Dtos;

/// <summary>
/// Total, DueCount, NextDueAt (see MistakeSummaryResponse) and RememberedCount (questions that have left the book) are of the
/// whole book; Items is limited. Copies of a passage come as one.
/// ServerNow is the moment for which this was worked out.
/// </summary>
public record MistakesResponse(
    int Total, int DueCount, DateTime? NextDueAt, int RememberedCount, DateTime ServerNow,
    IReadOnlyList<MistakeCourseItem> Courses,
    IReadOnlyList<QuizPassageResponse> Passages,
    IReadOnlyList<MistakeItem> Items);
