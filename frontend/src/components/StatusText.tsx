// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file, câu báo đúng / lỗi / cảnh báo luôn kèm icon

import type { HTMLAttributes } from 'react';
import { CheckCircle2, CircleAlert, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = {
  success: { Icon: CheckCircle2, className: 'text-success' },
  danger: { Icon: CircleAlert, className: 'text-danger' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
};

/** A message whose meaning does not depend on color alone: each tone has an icon of its own. */
export function StatusText({
  tone,
  className,
  children,
  ...props
}: { tone: keyof typeof TONES } & HTMLAttributes<HTMLDivElement>) {
  const { Icon, className: toneClass } = TONES[tone];
  return (
    <div className={cn('flex items-start gap-2 text-sm', toneClass, className)} {...props}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1 break-words">{children}</div>
    </div>
  );
}
