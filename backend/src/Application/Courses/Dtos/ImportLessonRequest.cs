// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using Llm.Application.Lessons.Dtos;
using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>Words and quiz are the requests of their editors. Everything is new: ids are rejected, versions ignored.</summary>
public record ImportLessonRequest(
    string? Title,
    string? ContentMarkdown,
    string? VideoUrl,
    IReadOnlyList<UpsertLessonWordRequest>? Words,
    UpsertQuizRequest? Quiz);
