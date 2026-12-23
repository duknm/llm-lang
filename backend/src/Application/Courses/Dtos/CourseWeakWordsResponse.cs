// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>AttemptedLearners is 0 when nobody has taken a quiz yet. Total may be more than the number of Items.</summary>
public record CourseWeakWordsResponse(
    LanguageResponse? Language,
    int AttemptedLearners,
    int Total,
    IReadOnlyList<CourseWeakWordItem> Items);
