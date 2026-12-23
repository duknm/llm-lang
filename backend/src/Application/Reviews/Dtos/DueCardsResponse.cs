// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Reviews.Dtos;

/// <summary>Total counts all due cards; Cards holds at most the requested limit.</summary>
public record DueCardsResponse(int Total, IReadOnlyList<ReviewCardResponse> Cards);
