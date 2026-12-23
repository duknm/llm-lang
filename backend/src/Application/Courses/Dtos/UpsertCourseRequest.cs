// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm LanguageCode, Track
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

public record UpsertCourseRequest(string Slug, string Title, string? Description, CourseLevel? Level,
    string? ThumbnailUrl, int OrderIndex, bool SequentialLock, string LanguageCode, string? Track);
