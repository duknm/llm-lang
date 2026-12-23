// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

public record ReviewWordResponse(
    Guid Id,
    string LanguageCode,
    string Direction,
    string FontFamily,
    string Text,
    string? TextAlt,
    string? Reading,
    string? MeaningVi,
    IReadOnlyList<string> MeaningsEn);
