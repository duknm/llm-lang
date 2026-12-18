using CodeForge.Domain.Enums;

namespace CodeForge.Domain.Entities;

public class Problem : Entity
{
    public Guid OwnerId { get; set; }
    public User Owner { get; set; } = null!;

    /// <summary>Short human-readable code, e.g. SUM2. Unique.</summary>
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string StatementMarkdown { get; set; } = string.Empty;
    public string? EditorialMarkdown { get; set; }
    public Difficulty Difficulty { get; set; }
    public int TimeLimitMs { get; set; }
    public int MemoryLimitKb { get; set; }
    public List<string> Tags { get; set; } = [];
    public bool IsPublic { get; set; }

    public List<TestCase> TestCases { get; set; } = [];
}
