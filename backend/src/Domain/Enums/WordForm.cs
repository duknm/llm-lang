// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file

namespace Llm.Domain.Enums;

/// <summary>Which written forms of a word a learner sees. A word without TextAlt always shows Text.</summary>
public enum WordForm
{
    Both,
    Text,
    TextAlt,
}
