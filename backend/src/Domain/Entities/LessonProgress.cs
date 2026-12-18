// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Domain.Entities;

/// <summary>A lesson the user has completed. CreatedAt is the completion time.</summary>
public class LessonProgress : Entity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
}
