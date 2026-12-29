// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Auth.Dtos;

/// <summary>Nullable, so that a missing password gets the message of the validator and not an English one.</summary>
public record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
