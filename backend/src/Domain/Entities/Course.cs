// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Domain.Enums;

namespace Llm.Domain.Entities;

public class Course : Entity
{
    public Guid OwnerId { get; set; }
    public User Owner { get; set; } = null!;
    public string Slug { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public CourseLevel Level { get; set; }
    public string? ThumbnailUrl { get; set; }
    public CourseStatus Status { get; set; } = CourseStatus.Draft;
    public int OrderIndex { get; set; }

    /// <summary>Learners must finish lessons in order.</summary>
    public bool SequentialLock { get; set; }

    public List<Chapter> Chapters { get; set; } = [];
}
