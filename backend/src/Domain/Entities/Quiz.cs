// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm Version để phát hiện hai nơi cùng sửa
// 2026-12-23: tạo file

namespace Llm.Domain.Entities;

/// <summary>The quiz at the end of a lesson. A lesson has at most one.</summary>
public class Quiz : Entity
{
    public Guid LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;

    /// <summary>Share of correct answers needed to pass, 1 to 100.</summary>
    public int PassPercent { get; set; } = 80;

    /// <summary>Raised by every save, also when only questions change, so that two editors cannot overwrite each other.</summary>
    public int Version { get; set; }

    public List<QuizQuestion> Questions { get; set; } = [];
}
