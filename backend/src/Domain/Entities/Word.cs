// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>A vocabulary item. Homographs with another reading or another TextAlt are separate words.</summary>
public class Word : Entity
{
    public Guid LanguageId { get; set; }
    public Language Language { get; set; } = null!;
    public string Text { get; set; } = string.Empty;

    /// <summary>The second written form (e.g. traditional Chinese). Null when it is the same as Text.</summary>
    public string? TextAlt { get; set; }
    public string? Reading { get; set; }
    public string? MeaningVi { get; set; }
    public WordExtra Extra { get; set; } = new();
}
