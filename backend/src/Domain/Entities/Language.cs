// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm tên hai dạng chữ, mã và font của dạng thứ hai
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>A language to learn. Adding one only takes a row, never code.</summary>
public class Language : Entity
{
    /// <summary>BCP 47 code, e.g. "zh", "en".</summary>
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string NativeName { get; set; } = string.Empty;

    /// <summary>"ltr" or "rtl", used as the HTML dir attribute.</summary>
    public string Direction { get; set; } = "ltr";

    /// <summary>CSS font-family value.</summary>
    public string FontFamily { get; set; } = string.Empty;
    public string TtsLocale { get; set; } = string.Empty;

    /// <summary>
    /// Names of the two written forms, Text and TextAlt, e.g. "Giản thể" and "Phồn thể". Learners can only choose a form
    /// when both are set.
    /// </summary>
    public string? TextName { get; set; }
    public string? TextAltName { get; set; }

    /// <summary>BCP 47 code and CSS font-family of TextAlt. Null means the same as Text.</summary>
    public string? TextAltLang { get; set; }
    public string? TextAltFontFamily { get; set; }

    public bool IsActive { get; set; } = true;
}
