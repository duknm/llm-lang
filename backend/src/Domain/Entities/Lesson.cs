namespace CodeForge.Domain.Entities;

public class Lesson : Entity
{
    public Guid ChapterId { get; set; }
    public Chapter Chapter { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string ContentMarkdown { get; set; } = string.Empty;
    public string? VideoUrl { get; set; }

    /// <summary>At most one problem per lesson. A lesson with a problem counts as done only after an AC submission.</summary>
    public Guid? ProblemId { get; set; }
    public Problem? Problem { get; set; }

    public int OrderIndex { get; set; }
}
