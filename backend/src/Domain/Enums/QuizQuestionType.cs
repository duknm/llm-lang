// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm NumberAnswer
// 2026-12-23: tạo file

namespace Llm.Domain.Enums;

public enum QuizQuestionType
{
    SingleChoice,
    TypedAnswer,

    /// <summary>One or more numbers, compared by value.</summary>
    NumberAnswer,
}
