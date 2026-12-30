// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>One assignment for the course owner and Admin. Send Version back when saving.</summary>
/// <param name="AssignedAt">Null for a draft.</param>
/// <param name="QuestionCount">0 for a draft without questions.</param>
/// <param name="LearnerIds">Who was chosen and is still in the class; empty when it is for the whole class.</param>
/// <param name="LearnersWithAttempts">Everyone whose attempts are lost by deleting it, also those who see it no more.</param>
public record AssignmentResponse(
    Guid Id,
    Guid CourseId,
    string Title,
    string? Note,
    DateTime DueAt,
    int? MaxAttempts,
    bool AllowLate,
    bool ShowAnswersAfterDue,
    bool IsForWholeClass,
    IReadOnlyList<Guid> LearnerIds,
    DateTime? AssignedAt,
    int Version,
    int QuestionCount,
    int? PassPercent,
    int? TimeLimitMinutes,
    int LearnersWithAttempts);
