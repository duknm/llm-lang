// LỊCH SỬ THAY ĐỔI
// 2026-12-26: LanguageItem thêm tên dạng chữ, mã và font của dạng thứ hai
// 2026-12-24: WordItem thêm MeaningVi
// 2026-12-23: tạo file

using System.Text.Json;

namespace Llm.Infrastructure.Persistence.ReferenceData;

/// <summary>Languages and word lists that every environment needs, read from the JSON files embedded in this assembly.</summary>
public record ReferenceDataSet(
    IReadOnlyList<ReferenceDataSet.LanguageItem> Languages,
    IReadOnlyList<ReferenceDataSet.WordListItem> WordLists)
{
    private const string ResourcePrefix = "Llm.Infrastructure.Persistence.ReferenceData.";
    private const string LanguagesResource = ResourcePrefix + "languages.json";

    public record LanguageItem(
        string Code, string Name, string NativeName, string Direction, string FontFamily, string TtsLocale, bool IsActive,
        string? TextName = null, string? TextAltName = null, string? TextAltLang = null, string? TextAltFontFamily = null);

    public record WordListItem(
        string Code, string LanguageCode, string Name, string Description, int OrderIndex, IReadOnlyList<WordItem> Words);

    public record WordItem(
        string Text, string? TextAlt, string? Reading, Domain.Entities.WordExtra Extra, string? MeaningVi = null);

    /// <summary>Every embedded JSON file other than languages.json is a word list.</summary>
    public static ReferenceDataSet ReadEmbedded()
    {
        var wordLists = typeof(ReferenceDataSet).Assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(ResourcePrefix, StringComparison.Ordinal) && name != LanguagesResource)
            .Order(StringComparer.Ordinal)
            .Select(Read<WordListItem>)
            .ToList();
        return new ReferenceDataSet(Read<List<LanguageItem>>(LanguagesResource), wordLists);
    }

    private static T Read<T>(string resource)
    {
        using var stream = typeof(ReferenceDataSet).Assembly.GetManifestResourceStream(resource)
            ?? throw new InvalidOperationException($"Embedded resource {resource} is missing.");
        return JsonSerializer.Deserialize<T>(stream, JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"Embedded resource {resource} is empty.");
    }
}
