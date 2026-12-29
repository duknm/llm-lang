// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, mã của các lỗi 409 mà trang làm bài phải phân biệt

namespace Llm.Application.Common;

/// <summary>Sent as "code" in the ProblemDetails. The frontend compares these names (QuizErrorCode in types/api.ts).</summary>
public static class ErrorCodes
{
    /// <summary>The questions are not those the learner has answered: load them again.</summary>
    public const string QuizChanged = nameof(QuizChanged);
    public const string AttemptsUsedUp = nameof(AttemptsUsedUp);
    public const string AssignmentClosed = nameof(AssignmentClosed);
}
