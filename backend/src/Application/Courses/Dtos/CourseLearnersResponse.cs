// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>Total counts every learner; Learners may hold fewer (see CourseProgressService.MaxLearners).</summary>
public record CourseLearnersResponse(int Total, IReadOnlyList<CourseLearnerResponse> Learners);
