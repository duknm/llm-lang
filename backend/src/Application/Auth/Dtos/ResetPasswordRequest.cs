// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Auth.Dtos;

/// <param name="Password">Nullable, so that a missing one gets the message of the validator and not an English one.</param>
public record ResetPasswordRequest(string? Password);
