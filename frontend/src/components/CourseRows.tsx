// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, danh sách khóa học mỗi khóa một dòng, dùng ở trang Khóa học và trang chủ

import { Link } from 'react-router-dom';
import { CourseLabels } from '@/components/CourseLabels';
import { ProgressBar, buttonClass } from '@/components/ui/primitives';
import { isFinished } from '@/lib/courseProgress';
import type { CourseSummary } from '@/types/api';

/** Courses for a learner, one row each: what it is, how far they are, and one way in. */
export function CourseRows({ courses, heading: Heading = 'h2' }: { courses: CourseSummary[]; heading?: 'h2' | 'h3' }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {courses.map((course) => {
        const isDone = isFinished(course);
        const isStarted = !isDone && course.completedLessons > 0;
        return (
          <li
            key={course.id}
            className="relative grid gap-3 p-4 transition-colors hover:bg-raised/50 sm:px-5 md:grid-cols-[minmax(0,1fr)_10rem_8.5rem] md:items-center md:gap-5 xl:grid-cols-[minmax(0,1fr)_18rem_8.5rem] xl:gap-8"
          >
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <CourseLabels course={course} />
              </div>
              <Heading className="break-words text-lg font-bold text-ink">{course.title}</Heading>
              <p className="text-sm text-ink-muted">
                {course.chapterCount} chương · {course.lessonCount} bài
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="flex justify-between gap-2 text-xs text-ink-soft">
                <span>{isDone ? 'Đã học xong' : `Đã học ${course.completedLessons}/${course.lessonCount} bài`}</span>
                <span className="font-semibold text-ink">{course.progressPercent}%</span>
              </p>
              <ProgressBar value={course.progressPercent} />
            </div>

            {/* Covers the row, so a click anywhere opens the course, and the keyboard stops once. */}
            <Link
              to={`/courses/${course.slug}`}
              className={buttonClass(isStarted ? 'primary' : 'outline', 'lg', "px-3 after:absolute after:inset-0 after:content-['']")}
            >
              {isStarted ? 'Học tiếp' : isDone ? 'Xem lại' : 'Xem khóa học'}
              <span className="sr-only">: {course.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
