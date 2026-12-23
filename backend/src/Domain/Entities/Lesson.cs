// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm Words
// 2026-12-23: thêm Quiz
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ ProblemId / Problem (gỡ bài tập lập trình)

namespace Llm.Domain.Entities;

public class Lesson : Entity
{
    public Guid ChapterId { get; set; }
    public Chapter Chapter { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string ContentMarkdown { get; set; } = string.Empty;
    public string? VideoUrl { get; set; }
    public int OrderIndex { get; set; }
    public Quiz? Quiz { get; set; }
    public List<LessonWord> Words { get; set; } = [];
}
