// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file, nhãn khóa Riêng tư

import { KeyRound } from 'lucide-react';
import type { CourseSummary } from '@/types/api';

/** Nothing for a public course. */
export function PrivateBadge({ course }: { course: Pick<CourseSummary, 'visibility'> }) {
  if (course.visibility !== 'Private') return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-info-soft px-2.5 py-0.5 text-xs font-semibold text-info">
      <KeyRound className="h-3 w-3 shrink-0" aria-hidden="true" /> Riêng tư
    </span>
  );
}
