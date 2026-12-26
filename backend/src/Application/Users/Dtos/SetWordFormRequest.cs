// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file

namespace Llm.Application.Users.Dtos;

/// <param name="Form">
/// The name of a WordForm. A string, because a value that is not in an enum fails while the JSON is read, with an English
/// message.
/// </param>
public record SetWordFormRequest(string? Form);
