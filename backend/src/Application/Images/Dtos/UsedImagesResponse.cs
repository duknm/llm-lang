// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file

namespace Llm.Application.Images.Dtos;

/// <summary>Read by frontend/functions/images, not by the pages.</summary>
/// <param name="Names">Such as "0123456789abcdef0123456789abcdef.png".</param>
public record UsedImagesResponse(IReadOnlyList<string> Names);
