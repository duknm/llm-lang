// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// Chapters to add at the end of a course, in the order given. What the file may leave out is nullable all the way down,
/// so that the validators report it instead of the model binding, whose messages are in English.
/// </summary>
public record ImportChaptersRequest(IReadOnlyList<ImportChapterRequest>? Chapters);
