// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Vocabulary.Dtos;

/// <summary>A word list with the caller's own progress in it.</summary>
public record WordListResponse(
    Guid Id,
    string Code,
    string LanguageCode,
    string LanguageName,
    string Name,
    string Description,
    int WordCount,
    int StartedCount,
    int DueCount);
