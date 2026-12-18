using CodeForge.Domain.Enums;

namespace CodeForge.Domain.Entities;

public class Submission : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid ProblemId { get; set; }
    public Problem Problem { get; set; } = null!;
    public ProgrammingLanguage Language { get; set; }
    public string SourceCode { get; set; } = string.Empty;
    public SubmissionStatus Status { get; set; } = SubmissionStatus.Pending;
    public Verdict? Verdict { get; set; }
    public int PassedCount { get; set; }
    public int TotalCount { get; set; }
    public int MaxTimeMs { get; set; }
    public int MaxMemoryKb { get; set; }
    public string? CompileOutput { get; set; }

    /// <summary>UTC. Set when the worker moves the submission to Judging; used to recover stuck submissions.</summary>
    public DateTime? JudgingStartedAt { get; set; }

    public List<SubmissionTestResult> TestResults { get; set; } = [];
}
