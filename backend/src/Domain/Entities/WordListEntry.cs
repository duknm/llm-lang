// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>A word in a list. OrderIndex is the order in which new cards are created.</summary>
public class WordListEntry : Entity
{
    public Guid WordListId { get; set; }
    public WordList WordList { get; set; } = null!;
    public Guid WordId { get; set; }
    public Word Word { get; set; } = null!;
    public int OrderIndex { get; set; }
}
