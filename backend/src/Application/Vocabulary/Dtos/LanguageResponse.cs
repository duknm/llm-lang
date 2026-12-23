// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Vocabulary.Dtos;

public record LanguageResponse(
    string Code, string Name, string NativeName, string Direction, string FontFamily, string TtsLocale);
