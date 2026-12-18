// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ phần đếm bài tập, test, bài nộp, verdict; giữ người dùng, khóa học, bài học

using Llm.Application.Abstractions;
using Llm.Application.Common;
using Llm.Application.Dashboard.Dtos;
using Llm.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Llm.Application.Dashboard;

/// <summary>
/// Dashboard numbers for the management area. Admin sees the whole system; an Author sees only
/// their own courses and the learners enrolled in them. Every number is an aggregate query.
/// </summary>
public class ManageStatsService(IAppDbContext db, ICurrentUser user)
{
    public async Task<ManageStatsResponse> GetAsync(CancellationToken ct)
    {
        var userId = user.RequireEditor();
        var isAdmin = user.IsAdmin;

        var courses = db.Courses.AsNoTracking();
        var lessons = db.Lessons.AsNoTracking();
        if (!isAdmin)
        {
            courses = courses.Where(c => c.OwnerId == userId);
            lessons = lessons.Where(l => l.Chapter.Course.OwnerId == userId);
        }

        // The Author count is system-wide; an Author's "users" are the distinct people enrolled in their courses.
        var usersByRole = await db.Users.AsNoTracking()
            .GroupBy(u => u.Role)
            .Select(g => new { Role = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Role, x => x.Count, ct);
        var totalAuthors = usersByRole.GetValueOrDefault(UserRole.Author);
        int totalUsers, totalLearners;
        if (isAdmin)
        {
            totalUsers = usersByRole.Values.Sum();
            totalLearners = usersByRole.GetValueOrDefault(UserRole.Learner);
        }
        else
        {
            totalUsers = totalLearners = await db.Enrollments.AsNoTracking()
                .Where(e => e.Course.OwnerId == userId)
                .Select(e => e.UserId)
                .Distinct()
                .CountAsync(ct);
        }

        var coursesByStatus = await courses
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);
        var totalLessons = await lessons.CountAsync(ct);

        return new ManageStatsResponse(
            isAdmin ? "all" : "author",
            totalUsers,
            totalLearners,
            totalAuthors,
            coursesByStatus.GetValueOrDefault(CourseStatus.Published),
            coursesByStatus.GetValueOrDefault(CourseStatus.Draft),
            totalLessons);
    }
}
