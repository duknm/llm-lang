using CodeForge.Application.Abstractions;
using CodeForge.Application.Common;
using CodeForge.Application.Leaderboard.Dtos;
using CodeForge.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace CodeForge.Application.Leaderboard;

public class LeaderboardService(IAppDbContext db)
{
    public async Task<PagedResult<LeaderboardEntry>> GetAsync(PageQuery query, CancellationToken ct)
    {
        var finished = db.Submissions.AsNoTracking().Where(s => s.Status == SubmissionStatus.Done);
        var submissionCounts = finished.GroupBy(s => s.UserId)
            .Select(group => new { UserId = group.Key, Total = group.Count() });
        var page = query.SafePage;
        var pageSize = query.SafePageSize;
        var total = await submissionCounts.CountAsync(ct);
        var offset = (page - 1L) * pageSize;
        if (offset >= total)
            return new PagedResult<LeaderboardEntry>([], total, page, pageSize);

        var solved = finished.Where(s => s.Verdict == Verdict.AC)
            .GroupBy(s => new { s.UserId, s.ProblemId })
            .Select(group => new { group.Key.UserId, FirstAcAt = group.Min(s => s.CreatedAt) })
            .GroupBy(s => s.UserId)
            .Select(group => new { UserId = group.Key, Count = group.Count(), LastAcAt = group.Max(s => s.FirstAcAt) });

        var rankings =
            from user in db.Users.AsNoTracking()
            join submissions in submissionCounts on user.Id equals submissions.UserId
            join accepted in solved on user.Id equals accepted.UserId into acceptedByUser
            from accepted in acceptedByUser.DefaultIfEmpty()
            select new
            {
                user.Id,
                user.DisplayName,
                user.Role,
                SolvedCount = (int?)accepted!.Count ?? 0,
                TotalSubmissions = submissions.Total,
                LastAcAt = (DateTime?)accepted!.LastAcAt ?? user.CreatedAt,
            };

        var rows = await rankings
            .OrderByDescending(row => row.SolvedCount).ThenBy(row => row.LastAcAt).ThenBy(row => row.Id)
            .Skip((int)offset).Take(pageSize).ToListAsync(ct);
        var items = rows.Select((row, index) => new LeaderboardEntry(
            (int)offset + index + 1, row.Id, row.DisplayName, row.Role, row.SolvedCount, row.TotalSubmissions, row.LastAcAt))
            .ToList();

        return new PagedResult<LeaderboardEntry>(items, total, page, pageSize);
    }
}
