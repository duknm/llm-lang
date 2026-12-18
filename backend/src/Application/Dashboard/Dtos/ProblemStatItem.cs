using CodeForge.Domain.Enums;

namespace CodeForge.Application.Dashboard.Dtos;

/// <summary>Finished (Done) submissions to one problem.</summary>
public record ProblemStatItem(
    Guid ProblemId,
    string Code,
    string Title,
    Difficulty Difficulty,
    int SubmissionCount,
    int AcCount,
    int AcRatePercent);
