// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>A word its author listed for one lesson. Not linked to <see cref="Word"/>, the shared vocabulary.</summary>
public class LessonWord : Entity
{
    public Guid LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
    public int OrderIndex { get; set; }
    public string Text { get; set; } = string.Empty;

    /// <summary>Second written form; null when it is the same as Text.</summary>
    public string? TextAlt { get; set; }
    public string? Reading { get; set; }
    public string MeaningVi { get; set; } = string.Empty;
    public string? Example { get; set; }
}
