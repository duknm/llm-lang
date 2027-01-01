// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm QuestionGroups để ghép đề biết mỗi bài có mấy câu
// 2026-12-29: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>One quiz, by the latest attempt of each learner. The average and the time are null before the first attempt.</summary>
public record CourseQuizItem(
    Guid LessonId,
    string Title,
    Guid ChapterId,
    string ChapterTitle,
    int AttemptedLearners,
    int PassedLearners,
    int? AverageScorePercent,
    DateTime? LastSubmittedAt,
    IReadOnlyList<QuestionGroupItem> QuestionGroups);
