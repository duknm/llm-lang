// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Vocabulary.Dtos;

/// <summary>DueBefore: end of the learner's local day, as a UTC instant.</summary>
public record WordListQuery(DateTimeOffset? DueBefore);
