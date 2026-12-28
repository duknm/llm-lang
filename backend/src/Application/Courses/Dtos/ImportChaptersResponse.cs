// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>How many of each were created.</summary>
public record ImportChaptersResponse(int Chapters, int Lessons, int Words, int Questions);
