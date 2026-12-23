// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm Language và Words
// 2026-12-23: thêm Quiz
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ ProblemId, ProblemCode, ProblemTitle

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Lessons.Dtos;

/// <summary>Matches `LessonDetail` in frontend/src/types/api.ts.</summary>
public record LessonDetailResponse
{
    public Guid Id { get; init; }
    public Guid ChapterId { get; init; }
    public Guid CourseId { get; init; }
    public string CourseSlug { get; init; } = string.Empty;
    public string CourseTitle { get; init; } = string.Empty;
    public string ChapterTitle { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string ContentMarkdown { get; init; } = string.Empty;
    public string? VideoUrl { get; init; }
    public int OrderIndex { get; init; }

    /// <summary>Null when the lesson has no quiz.</summary>
    public LessonQuizResponse? Quiz { get; init; }

    /// <summary>Null when the course has no language yet.</summary>
    public LanguageResponse? Language { get; init; }
    public IReadOnlyList<LessonWordResponse> Words { get; init; } = [];
    public bool IsCompleted { get; init; }
    public int LessonPosition { get; init; }
    public int TotalCourseLessons { get; init; }
    public Guid? PrevLessonId { get; init; }
    public string? PrevLessonTitle { get; init; }
    public Guid? NextLessonId { get; init; }
    public string? NextLessonTitle { get; init; }
}
