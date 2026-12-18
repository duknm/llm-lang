namespace CodeForge.Domain.Entities;

public class TestCase : Entity
{
    public Guid ProblemId { get; set; }
    public Problem Problem { get; set; } = null!;
    public string Input { get; set; } = string.Empty;
    public string ExpectedOutput { get; set; } = string.Empty;

    /// <summary>Only sample tests may be shown to learners; the rest are hidden tests.</summary>
    public bool IsSample { get; set; }
    public int OrderIndex { get; set; }
}
