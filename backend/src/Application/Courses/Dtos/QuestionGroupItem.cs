// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file

using Llm.Domain.Enums;

namespace Llm.Application.Courses.Dtos;

/// <summary>Of one quiz: the questions of one type that have no passage, or one passage with the types of its questions.</summary>
public record QuestionGroupItem(bool IsPassage, int Count, IReadOnlyList<QuizQuestionType> Types);
