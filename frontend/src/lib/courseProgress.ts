// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nhớ thêm khóa mở gần nhất ở khu Quản lý
// 2026-12-28: tạo file, bài học tiếp theo, quyền mở bài và khóa mở gần nhất

import type { CourseDetail, CourseSummary, User } from '@/types/api';

/** The owner and Admins open lessons without enrolling. */
export const canOpenLessons = (user: User | null, course: CourseSummary) =>
  Boolean(user && (course.isEnrolled || user.role === 'Admin' || user.id === course.ownerId));

export const isFinished = (course: CourseSummary) =>
  course.lessonCount > 0 && course.completedLessons >= course.lessonCount;

/** The first lesson that is not done yet and can be opened. */
export const findNextLesson = (course: CourseDetail) =>
  course.chapters.flatMap((chapter) => chapter.lessons).find((lesson) => !lesson.isCompleted && !lesson.isLocked);

// The API does not tell which course was open last, so this browser remembers it. Per user: a computer can be shared.
const lastCourseKey = (userId: string, area: CourseArea) =>
  area === 'manage' ? `llm_last_managed_course_${userId}` : `llm_last_course_${userId}`;

/** Learning a course and managing one are remembered separately. */
type CourseArea = 'learn' | 'manage';

export function readLastCourseId(userId: string, area: CourseArea = 'learn'): string | null {
  try {
    return localStorage.getItem(lastCourseKey(userId, area));
  } catch {
    return null;
  }
}

/** Null forgets it. */
export function saveLastCourseId(userId: string, courseId: string | null, area: CourseArea = 'learn'): void {
  try {
    if (courseId) localStorage.setItem(lastCourseKey(userId, area), courseId);
    else localStorage.removeItem(lastCourseKey(userId, area));
  } catch {
    // Blocked or full: the page then goes by the list of courses.
  }
}
