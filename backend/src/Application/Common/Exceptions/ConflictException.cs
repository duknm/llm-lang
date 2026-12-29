// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm mã lỗi (Code)
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Application.Common.Exceptions;

/// <summary>Code is one of ErrorCodes, for a conflict that the frontend must tell from the others.</summary>
public class ConflictException(string message, string? code = null) : Exception(message)
{
    public string? Code { get; } = code;
}
