using CodeForge.Application.Common;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Problems.Dtos;

/// <summary>Query string of GET /api/problems.</summary>
public class ProblemQuery : PageQuery
{
    public Difficulty? Difficulty { get; set; }
    public string? Tag { get; set; }
    public string? Course { get; set; }

    /// <summary>"solved", "unsolved", or anything else for all.</summary>
    public string? Status { get; set; }

    /// <summary>Matches code or title, case-insensitive.</summary>
    public string? Search { get; set; }
}
