// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm NextDueAt
// 2026-12-31: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Mistakes.Dtos;

/// <summary>Total, DueCount and NextDueAt are of all its questions in the book, also those that did not fit into the list.</summary>
public record MistakeCourseItem(Guid Id, string Title, LanguageResponse? Language, int Total, int DueCount, DateTime? NextDueAt);
