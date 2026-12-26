// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thêm TextAltLang và TextAltFontFamily
// 2026-12-24: thêm TtsLocale và Example
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>A Word or a LessonWord. Example is null for a Word, MeaningsEn is empty for a LessonWord.</summary>
public record ReviewWordResponse(
    Guid Id,
    string LanguageCode,
    string Direction,
    string FontFamily,
    string TtsLocale,
    string Text,
    string? TextAlt,
    string? TextAltLang,
    string? TextAltFontFamily,
    string? Reading,
    string? MeaningVi,
    IReadOnlyList<string> MeaningsEn,
    string? Example);
