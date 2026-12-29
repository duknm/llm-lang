// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tách STATUS_LABELS để bộ lọc dùng cùng chữ
// 2026-12-29: tạo file, nhãn trạng thái xuất bản của khóa học (tách từ ManagePage)

import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CourseStatus as Status } from '@/types/api';

export const STATUS_LABELS: Record<Status, string> = { Published: 'Đã xuất bản', Draft: 'Bản nháp' };

export function CourseStatus({ status }: { status: Status }) {
  const isPublished = status === 'Published';
  const Icon = isPublished ? Eye : EyeOff;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
        isPublished ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
      )}
    >
      <Icon aria-hidden="true" className="h-3 w-3 shrink-0" /> {STATUS_LABELS[status]}
    </span>
  );
}
