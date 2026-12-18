using CodeForge.Domain.Enums;

namespace CodeForge.Domain.Entities;

public class SubmissionTestResult : Entity
{
    public Guid SubmissionId { get; set; }
    public Submission Submission { get; set; } = null!;
    public Guid TestCaseId { get; set; }
    public TestCase TestCase { get; set; } = null!;
    public int OrderIndex { get; set; }
    public Verdict Verdict { get; set; }
    public int TimeMs { get; set; }
    public int MemoryKb { get; set; }
}
