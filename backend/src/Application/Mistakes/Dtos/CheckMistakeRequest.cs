// LỊCH SỬ THAY ĐỔI
// 2026-12-31: tạo file

namespace Llm.Application.Mistakes.Dtos;

/// <summary>
/// Id is made by the browser for this answer: sending it again gives the first result back.
/// Revision is the one of the MistakeItem that was answered.
/// </summary>
public record CheckMistakeRequest(Guid Id, string? Answer, string? Revision);
