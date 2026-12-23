// LỊCH SỬ THAY ĐỔI
// 2026-12-24: màu theo vai trò, thêm mèo ngủ
// 2026-12-23: tạo file

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { hasSlowRequest, subscribeToSlowRequests } from '@/api/client';
import { Cat } from '@/components/Cat';

/** Says why nothing happens while the API wakes up. Above dialogs too; it pushes the page down instead of covering it. */
export function SlowRequestNotice() {
  const isWaiting = useSyncExternalStore(subscribeToSlowRequests, hasSlowRequest);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const notice = ref.current;
    if (!isWaiting || !notice) return;

    // Measured, because the text takes two lines on a narrow screen or with a large font.
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--notice-height', `${notice.getBoundingClientRect().height}px`)
    );
    observer.observe(notice);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--notice-height');
    };
  }, [isWaiting]);

  // Always in the page, or screen readers miss the text when it appears.
  return (
    <div ref={ref} role="status" className="sticky top-0 z-[60]">
      {isWaiting && (
        <p className="flex items-center justify-center gap-2 border-b border-warning-line bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning">
          <Cat pose="sleepy" className="h-7 w-7 shrink-0" />
          Máy chủ đang khởi động, có thể mất khoảng 1 phút
        </p>
      )}
    </div>
  );
}
