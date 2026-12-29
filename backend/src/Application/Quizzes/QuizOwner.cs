// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using System.Linq.Expressions;
using Llm.Application.Common;
using Llm.Domain.Entities;

namespace Llm.Application.Quizzes;

/// <summary>What a quiz belongs to: a lesson or an assignment.</summary>
internal record QuizOwner
{
    private readonly Guid? _lessonId;
    private readonly Guid? _assignmentId;

    private QuizOwner(Guid? lessonId, Guid? assignmentId) => (_lessonId, _assignmentId) = (lessonId, assignmentId);

    public static QuizOwner Lesson(Guid id) => new(id, null);
    public static QuizOwner Assignment(Guid id) => new(null, id);

    /// <summary>True for the one quiz it can have.</summary>
    public Expression<Func<Quiz, bool>> HasQuiz => q => q.LessonId == _lessonId && q.AssignmentId == _assignmentId;

    public string QuizNotFoundMessage => _lessonId is null ? ErrorMessages.AssignmentQuizNotFound : ErrorMessages.QuizNotFound;

    public Quiz NewQuiz() => new() { LessonId = _lessonId, AssignmentId = _assignmentId };
}
