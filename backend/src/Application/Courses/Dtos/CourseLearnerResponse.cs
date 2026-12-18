// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ LastSubmission (bài nộp gần nhất)

namespace Llm.Application.Courses.Dtos;

/// <summary>Matches `CourseLearnerProgress` in frontend/src/types/api.ts.</summary>
public record CourseLearnerResponse(
    Guid UserId,
    string DisplayName,
    string Email,
    DateTime EnrolledAt,
    int CompletedLessons,
    int TotalLessons,
    int ProgressPercent);
