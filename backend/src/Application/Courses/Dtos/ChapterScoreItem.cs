// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>Counts the questions of the latest attempt of each learner at each quiz of the chapter.</summary>
public record ChapterScoreItem(
    Guid ChapterId,
    string Title,
    int CorrectCount,
    int TotalCount,
    int CorrectPercent,
    int AttemptedLearners);
