// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm khóa học của thẻ
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Reviews.Dtos;

/// <summary>
/// Everything ts-fsrs needs to schedule the next review, plus the word to show.
/// CourseId and CourseTitle are null for a word of the shared vocabulary.
/// </summary>
public record ReviewCardResponse(
    Guid Id,
    ReviewState State,
    DateTime DueAt,
    DateTime? LastReviewAt,
    double Stability,
    double Difficulty,
    double ScheduledDays,
    int LearningStep,
    int Reps,
    int Lapses,
    Guid? CourseId,
    string? CourseTitle,
    ReviewWordResponse Word);
