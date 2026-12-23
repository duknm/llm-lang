// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>
/// The version of a lesson's word list; no row until the list is first saved. Kept out of <see cref="Lesson"/>,
/// where a concurrency token would make ordinary lesson saves and deletes fail.
/// </summary>
public class LessonWordSet : Entity
{
    public Guid LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;

    /// <summary>Raised by every save, so that two editors cannot overwrite each other.</summary>
    public int Version { get; set; }
}
