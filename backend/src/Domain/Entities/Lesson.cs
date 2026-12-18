// LỊCH SỬ THAY ĐỔI
// 2026-12-18: bỏ ProblemId / Problem (gỡ bài tập lập trình)

namespace CodeForge.Domain.Entities;

public class Lesson : Entity
{
    public Guid ChapterId { get; set; }
    public Chapter Chapter { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string ContentMarkdown { get; set; } = string.Empty;
    public string? VideoUrl { get; set; }
    public int OrderIndex { get; set; }
}
