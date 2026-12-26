// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm tên dạng chữ, mã và font của dạng thứ hai; thêm From
// 2026-12-23: tạo file

using Llm.Domain.Entities;

namespace Llm.Application.Vocabulary.Dtos;

/// <summary>Matches `Language` in frontend/src/types/api.ts.</summary>
public record LanguageResponse(
    string Code, string Name, string NativeName, string Direction, string FontFamily, string TtsLocale,
    string? TextName, string? TextAltName, string? TextAltLang, string? TextAltFontFamily)
{
    /// <summary>EF reads the whole row and then calls this, so only use it in the last Select of a query.</summary>
    public static LanguageResponse From(Language l) => new(
        l.Code, l.Name, l.NativeName, l.Direction, l.FontFamily, l.TtsLocale,
        l.TextName, l.TextAltName, l.TextAltLang, l.TextAltFontFamily);
}
