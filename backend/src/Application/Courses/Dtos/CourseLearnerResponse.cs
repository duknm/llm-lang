namespace CodeForge.Application.Courses.Dtos;

/// <summary>Matches `CourseLearnerProgress` in frontend/src/types/api.ts.</summary>
public record CourseLearnerResponse(
    Guid UserId,
    string DisplayName,
    string Email,
    DateTime EnrolledAt,
    int CompletedLessons,
    int TotalLessons,
    int ProgressPercent,
    LearnerLastSubmission? LastSubmission);
