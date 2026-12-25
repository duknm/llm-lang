// LỊCH SỬ THAY ĐỔI
// 2026-12-25: thêm Visibility
// 2026-12-23: thêm LanguageCode, LanguageName, Track
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

/// <summary>Matches `CourseSummary` in frontend/src/types/api.ts. Learners get this too, so it never has the invite code.</summary>
public record CourseListItem
{
    public Guid Id { get; init; }
    public Guid OwnerId { get; init; }
    public string OwnerName { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public CourseLevel Level { get; init; }
    public string? ThumbnailUrl { get; init; }

    /// <summary>Null for courses saved before languages were required.</summary>
    public string? LanguageCode { get; init; }
    public string? LanguageName { get; init; }
    public string? Track { get; init; }
    public CourseStatus Status { get; init; }
    public CourseVisibility Visibility { get; init; }
    public int OrderIndex { get; init; }
    public int ChapterCount { get; init; }
    public int LessonCount { get; init; }
    public int CompletedLessons { get; init; }
    public int ProgressPercent { get; init; }
    public bool IsEnrolled { get; init; }
    public bool SequentialLock { get; init; }
}
