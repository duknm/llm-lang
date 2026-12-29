// LỊCH SỬ THAY ĐỔI
// 2026-12-29: quiz thuộc bài học hoặc bài tập về nhà
// 2026-12-28: thêm TimeLimitMinutes
// 2026-12-23: thêm Version để phát hiện hai nơi cùng sửa
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>
/// The quiz at the end of a lesson, or the questions of an assignment: exactly one of the two, and each has at most one.
/// </summary>
public class Quiz : Entity
{
    public Guid? LessonId { get; set; }
    public Lesson? Lesson { get; set; }
    public Guid? AssignmentId { get; set; }
    public Assignment? Assignment { get; set; }

    /// <summary>Share of correct answers needed to pass, 1 to 100.</summary>
    public int PassPercent { get; set; } = 80;

    /// <summary>1 to 300, or null for no limit. The browser keeps the time: the API accepts late answers.</summary>
    public int? TimeLimitMinutes { get; set; }

    /// <summary>Raised by every save, also when only questions or passages change, so that two editors cannot overwrite each other.</summary>
    public int Version { get; set; }

    public List<QuizQuestion> Questions { get; set; } = [];
}
