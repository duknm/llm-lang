// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đổi tên từ CourseRows, mỗi khóa một thẻ thay cho một dòng, có thêm mô tả
// 2026-12-29: tạo file, danh sách khóa học mỗi khóa một dòng, dùng ở trang Khóa học và trang chủ

import { Link } from 'react-router-dom';
import { COVERS_CARD, CourseCard, CourseGrid } from '@/components/CourseCard';
import { CourseLabels } from '@/components/CourseLabels';
import { ProgressBar, buttonClass } from '@/components/ui/primitives';
import { isFinished } from '@/lib/courseProgress';
import type { CourseSummary } from '@/types/api';

/** Courses for a learner: what each one is, how far they are, and one way in. */
export function CourseCards({ courses, heading: Heading = 'h2' }: { courses: CourseSummary[]; heading?: 'h2' | 'h3' }) {
  return (
    <CourseGrid>
      {courses.map((course) => {
        const isDone = isFinished(course);
        const isStarted = !isDone && course.completedLessons > 0;
        return (
          <CourseCard
            key={course.id}
            labels={<CourseLabels course={course} />}
            title={<Heading className="break-words text-lg font-bold text-ink">{course.title}</Heading>}
            facts={`${course.chapterCount} chương · ${course.lessonCount} bài`}
          >
            {course.description.trim() && (
              <p className="line-clamp-2 break-words text-sm text-ink-soft">{course.description}</p>
            )}
            {/* At the bottom, also when another card of the same row is higher. */}
            <div className="mt-auto flex items-end gap-4 pt-2">
              <div className="min-w-0 flex-1 space-y-1.5 pb-1">
                <p className="flex flex-wrap justify-between gap-x-2 text-xs text-ink-soft">
                  <span>{isDone ? 'Đã học xong' : `Đã học ${course.completedLessons}/${course.lessonCount} bài`}</span>
                  <span className="font-semibold text-ink">{course.progressPercent}%</span>
                </p>
                <ProgressBar value={course.progressPercent} />
              </div>
              {/* Covers the card, so a click anywhere opens the course, and the keyboard stops once. */}
              <Link
                to={`/courses/${course.slug}`}
                className={buttonClass(isStarted ? 'primary' : 'outline', 'md', `h-11 shrink-0 md:h-9 ${COVERS_CARD}`)}
              >
                {isStarted ? 'Học tiếp' : isDone ? 'Xem lại' : 'Xem khóa học'}
                <span className="sr-only">: {course.title}</span>
              </Link>
            </div>
          </CourseCard>
        );
      })}
    </CourseGrid>
  );
}
