// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>Every lesson with a quiz, in course order. Chapters only holds those where someone has taken a quiz.</summary>
public record CourseQuizzesResponse(
    int LearnerCount,
    IReadOnlyList<CourseQuizItem> Quizzes,
    IReadOnlyList<ChapterScoreItem> Chapters);
