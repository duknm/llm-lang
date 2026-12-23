// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { hasSlowRequest, subscribeToSlowRequests } from '@/api/client';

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
        <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900 dark:bg-amber-900 dark:text-amber-100">
          Máy chủ đang khởi động, có thể mất khoảng 1 phút
        </p>
      )}
    </div>
  );
}
