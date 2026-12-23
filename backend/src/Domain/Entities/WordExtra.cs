// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>Optional dictionary data of a word, stored as one jsonb column. Replace the whole object to change it.</summary>
public record WordExtra
{
    public IReadOnlyList<string> MeaningsEn { get; init; } = [];
    public IReadOnlyList<string> PartsOfSpeech { get; init; } = [];
    public IReadOnlyList<string> Classifiers { get; init; } = [];
    public IReadOnlyList<string> Levels { get; init; } = [];

    /// <summary>Rank in the source: lower means more common.</summary>
    public int? Frequency { get; init; }
}
