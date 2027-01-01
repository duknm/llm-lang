// LỊCH SỬ THAY ĐỔI
// 2027-01-01: không in ra giấy
// 2026-12-28: đo chiều cao bằng useHeightVariable dùng chung
// 2026-12-24: màu theo vai trò, thêm mèo ngủ
// 2026-12-23: tạo file

import { useSyncExternalStore } from 'react';
import { hasSlowRequest, subscribeToSlowRequests } from '@/api/client';
import { Cat } from '@/components/Cat';
import { useHeightVariable } from '@/lib/heightVariable';

/** Says why nothing happens while the API wakes up. Above dialogs too; it pushes the page down instead of covering it. */
export function SlowRequestNotice() {
  const isWaiting = useSyncExternalStore(subscribeToSlowRequests, hasSlowRequest);
  const ref = useHeightVariable('--notice-height');

  // Always in the page, or screen readers miss the text when it appears.
  return (
    <div ref={ref} role="status" className="sticky top-0 z-[60] print:hidden">
      {isWaiting && (
        <p className="flex items-center justify-center gap-2 border-b border-warning-line bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning">
          <Cat pose="sleepy" className="h-7 w-7 shrink-0" />
          Máy chủ đang khởi động, có thể mất khoảng 1 phút
        </p>
      )}
    </div>
  );
}
