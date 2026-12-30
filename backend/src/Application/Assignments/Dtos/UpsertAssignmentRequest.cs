// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Assignments.Dtos;

/// <summary>
/// LearnerIds is ignored when the assignment is for the whole class.
/// SourceLessonId is only for creating: the quiz of that lesson is copied and the assignment is given at once. Without it,
/// the new assignment is a draft that still needs its questions.
/// Version is only for editing: the one that was loaded.
/// </summary>
public record UpsertAssignmentRequest(
    string Title,
    string? Note,
    DateTimeOffset? DueAt,
    int? MaxAttempts,
    bool AllowLate,
    bool ShowAnswersAfterDue,
    bool IsForWholeClass,
    IReadOnlyList<Guid>? LearnerIds = null,
    Guid? SourceLessonId = null,
    int? Version = null);
