// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>A course whose lesson words the caller reviews.</summary>
public record ReviewCourseItem(Guid CourseId, string Title, string LanguageName, int StartedCount, int DueCount);
