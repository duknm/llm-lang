// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm dữ liệu của Sổ câu sai
// 2026-12-30: làm mới cả bài về nhà khi vào hay rời khóa
// 2026-12-29: thêm kết quả theo từng bài quiz của lớp
// 2026-12-29: thêm phần xem quiz của khu Quản lý
// 2026-12-25: tạo file, gom danh sách cache cần làm mới (chuyển từ ManagePage), thêm hồ sơ và mã mời

import type { QueryClient } from '@tanstack/react-query';

/** Everything that depends on what a course contains, who may see it, or who is in it. */
const COURSE_QUERY_KEYS = [
  'courses', 'course', 'lesson', 'my-profile', 'lesson-reviews', 'review-courses',
  'manage-courses', 'manage-course-detail', 'manage-stats', 'manage-invite-code', 'manage-quiz-view',
  'manage-course-learners', 'manage-course-weak-words', 'manage-learner-progress', 'manage-learner-attempt',
  'manage-course-quizzes', 'manage-course-quiz',
  'my-assignments', 'my-assignment', 'my-assignment-result', 'mistakes', 'mistakes-summary',
  'manage-assignments', 'manage-assignment', 'manage-assignment-results',
];

/** Resolves when what is on screen has been loaded again; the rest is loaded when it is shown. */
export const refreshCourseData = (queryClient: QueryClient) =>
  Promise.all(COURSE_QUERY_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
