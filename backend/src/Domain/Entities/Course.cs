// LỊCH SỬ THAY ĐỔI
// 2026-12-25: thêm Visibility và InviteCode
// 2026-12-23: thêm Language và Track (nhãn kỳ thi)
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

    /// <summary>Null only for courses created before this field existed; required when saving a course.</summary>
    public Guid? LanguageId { get; set; }
    public Language? Language { get; set; }

    /// <summary>Exam label, e.g. "HSK", "TOEIC". Free text.</summary>
    public string? Track { get; set; }
    public CourseStatus Status { get; set; } = CourseStatus.Draft;

    /// <summary>Independent of Status: a draft is hidden either way.</summary>
    public CourseVisibility Visibility { get; set; } = CourseVisibility.Public;

    /// <summary>
    /// Always set while the course is private, and kept when it becomes public, to be used again later.
    /// Only for the owner and Admin: never copy it to a DTO that learners can get.
    /// </summary>
    public string? InviteCode { get; set; }
    public int OrderIndex { get; set; }

    /// <summary>Learners must finish lessons in order.</summary>
    public bool SequentialLock { get; set; }

    public List<Chapter> Chapters { get; set; } = [];
}
