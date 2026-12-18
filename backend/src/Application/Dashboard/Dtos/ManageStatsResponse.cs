// LỊCH SỬ THAY ĐỔI
// 2026-12-18: bỏ số liệu bài tập, test, bài nộp, verdict, ngôn ngữ lập trình

namespace CodeForge.Application.Dashboard.Dtos;

/// <summary>Matches `ManageDashboardStats` in frontend/src/types/api.ts. Scope is "all" (Admin) or "author".</summary>
public record ManageStatsResponse(
    string Scope,
    int TotalUsers,
    int TotalLearners,
    int TotalAuthors,
    int PublishedCourses,
    int DraftCourses,
    int TotalLessons);
