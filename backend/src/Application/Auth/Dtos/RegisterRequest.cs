// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Application.Auth.Dtos;

public record RegisterRequest(string Email, string Password, string? DisplayName);
