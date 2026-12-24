// LỊCH SỬ THAY ĐỔI
// 2026-12-24: lọc theo khóa học
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>DueBefore: end of the learner's local day, as a UTC instant.</summary>
public record DueCardsQuery(DateTimeOffset? DueBefore, Guid? WordListId = null, Guid? CourseId = null, int Limit = 50);
