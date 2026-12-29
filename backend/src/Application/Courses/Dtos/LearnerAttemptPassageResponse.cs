// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Courses.Dtos;

/// <summary>
/// The passage as it is now. IsEdited: saved at or after the moment of the attempt, so the learner may have read another
/// text. Its questions do not tell: saving a passage does not touch them.
/// </summary>
public record LearnerAttemptPassageResponse(Guid Id, string? Title, string Content, string? Source, bool IsEdited)
    : QuizPassageResponse(Id, Title, Content, Source);
