// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>A set of words to study, e.g. one exam level. A word may be in many lists.</summary>
public class WordList : Entity
{
    public Guid LanguageId { get; set; }
    public Language Language { get; set; } = null!;
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int OrderIndex { get; set; }
    public List<WordListEntry> Entries { get; set; } = [];
}
