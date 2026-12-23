// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Reviews.Dtos;

/// <summary>One review: the rating and the card state that ts-fsrs computed from it.</summary>
public record SubmitReviewRequest(
    ReviewRating Rating,
    DateTimeOffset ReviewedAt,
    ReviewState State,
    DateTimeOffset DueAt,
    double Stability,
    double Difficulty,
    double ScheduledDays,
    int LearningStep,
    int Reps,
    int Lapses);
