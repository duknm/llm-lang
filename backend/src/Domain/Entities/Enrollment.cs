namespace CodeForge.Domain.Entities;

/// <summary>A learner joined a course (P1). CreatedAt is the enrollment time.</summary>
public class Enrollment : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid CourseId { get; set; }
    public Course Course { get; set; } = null!;
}
