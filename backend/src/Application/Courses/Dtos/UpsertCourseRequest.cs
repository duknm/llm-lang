// LỊCH SỬ THAY ĐỔI
// 2026-12-30: LanguageCode rỗng là không gắn ngôn ngữ, null là lỗi
// 2026-12-25: thêm Visibility, cho phép null
// 2026-12-23: thêm LanguageCode, Track
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

/// <param name="LanguageCode">
/// Empty for a course without a language. Null, also when it is left out, is an error: it must never take the language away.
/// </param>
/// <param name="Visibility">
/// Null (also when a page from before this field leaves it out) keeps the current value, or means Public for a new course.
/// </param>
public record UpsertCourseRequest(string Slug, string Title, string? Description, CourseLevel? Level,
    string? ThumbnailUrl, int OrderIndex, bool SequentialLock, string? LanguageCode, string? Track,
    CourseVisibility? Visibility = null);
