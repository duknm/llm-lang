// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, thanh dính đáy màn hình cho menu và bài học

import type { ReactNode } from 'react';
import { useHeightVariable } from '@/lib/heightVariable';
import { cn } from '@/lib/utils';

/**
 * Sticks to the bottom of the screen. Put it last on the page: it takes up its own space there, so it never covers the
 * end of the page, and `--bottom-bar-height` keeps focused elements clear of it. One at a time.
 */
export function BottomBar({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useHeightVariable('--bottom-bar-height');
  return (
    <div
      ref={ref}
      className={cn('sticky bottom-0 z-40 border-t border-line bg-page pb-[env(safe-area-inset-bottom)]', className)}
    >
      {children}
    </div>
  );
}
