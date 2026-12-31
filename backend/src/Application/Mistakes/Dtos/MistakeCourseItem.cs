// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Mistakes.Dtos;

/// <summary>Total and DueCount are of all its questions in the book, also those that did not fit into the list.</summary>
public record MistakeCourseItem(Guid Id, string Title, LanguageResponse? Language, int Total, int DueCount);
