// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file (chuyển IsStorable, Fits từ các validator)

using Llm.Application.Quizzes;

namespace Llm.Application.Common;

public static class StorableText
{
    /// <summary>PostgreSQL text cannot hold \0: saving it is an unexpected error, so validators reject it first.</summary>
    public static bool IsStorable(string? value) => value?.Contains('\0') != true;

    /// <summary>Measured as `QuizGrading.Clean` stores it: composing a text can make it longer.</summary>
    public static bool Fits(string? value, int maxLength) => value is null || QuizGrading.Clean(value).Length <= maxLength;
}
