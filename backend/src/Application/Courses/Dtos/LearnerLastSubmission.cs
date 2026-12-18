using CodeForge.Domain.Enums;

namespace CodeForge.Application.Courses.Dtos;

/// <summary>Latest submission of a learner to any problem of the course. Verdict is null until judged.</summary>
public record LearnerLastSubmission(string ProblemCode, Verdict? Verdict, DateTime CreatedAt);
