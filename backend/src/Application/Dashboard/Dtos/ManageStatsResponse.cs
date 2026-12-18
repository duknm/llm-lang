// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ số liệu bài tập, test, bài nộp, verdict, ngôn ngữ lập trình

namespace Llm.Application.Dashboard.Dtos;

/// <summary>Matches `ManageDashboardStats` in frontend/src/types/api.ts. Scope is "all" (Admin) or "author".</summary>
public record ManageStatsResponse(
    string Scope,
    int TotalUsers,
    int TotalLearners,
    int TotalAuthors,
    int PublishedCourses,
    int DraftCourses,
    int TotalLessons);
