using CodeForge.Application.Common;

namespace CodeForge.Application.Submissions.Dtos;

public class SubmissionQuery : PageQuery
{
    public string? Problem { get; set; }
    public Guid? User { get; set; }
    public bool OnlyMine { get; set; }
}
