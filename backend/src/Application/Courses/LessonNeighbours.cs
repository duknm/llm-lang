// LỊCH SỬ THAY ĐỔI
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

namespace Llm.Application.Courses;

public record LessonNeighbours(int Position, int Total, OutlineLesson? Previous, OutlineLesson? Next);
