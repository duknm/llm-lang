namespace CodeForge.Application.Courses.Dtos;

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
