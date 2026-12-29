// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, các nhãn của khóa học: cấp độ, ngôn ngữ, kỳ thi, Riêng tư (gom từ các trang)

import { PrivateBadge } from '@/components/PrivateBadge';
import type { CourseLevel, CourseSummary } from '@/types/api';

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  Beginner: 'Cơ bản',
  Intermediate: 'Trung cấp',
  Advanced: 'Nâng cao',
};

/** What kind of course it is. Goes into a row that wraps. */
export function CourseLabels({ course }: { course: CourseSummary }) {
  return (
    <>
      {[LEVEL_LABELS[course.level], course.languageName, course.track].filter(Boolean).map((label) => (
        <span key={label} className="rounded-full bg-raised px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
          {label}
        </span>
      ))}
      <PrivateBadge course={course} />
    </>
  );
}
