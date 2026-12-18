// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Application.Courses.Dtos;

/// <summary>Matches `CourseDetail` in frontend/src/types/api.ts.</summary>
public record CourseDetailResponse : CourseListItem
{
    public CourseDetailResponse(CourseListItem summary, IReadOnlyList<ChapterResponse> chapters)
        : base(summary)
    {
        Chapters = chapters;
    }

    public IReadOnlyList<ChapterResponse> Chapters { get; init; }
}
