namespace CodeForge.Domain.Entities;

/// <summary>One-level discussion comment under a problem (P2, F14). Content is stored trimmed.</summary>
public class ProblemComment : Entity
{
    public Guid ProblemId { get; set; }
    public Problem Problem { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public string Content { get; set; } = string.Empty;
}
