// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { useEffect, useRef, useState } from 'react';
import { Clock, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Seconds left at which a screen reader says so. Never every second. */
const ANNOUNCED = [300, 60];

const secondsLeft = (deadline: number) => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

/**
 * Counts down to `deadline` and stays in sight below the header. Always worked out from the current time, because the
 * timers of a tab in the background are slowed down or stopped.
 */
export function QuizClock({
  deadline,
  isResumed,
  onExpire,
}: {
  deadline: number;
  /** The attempt was started before this page was opened. */
  isResumed: boolean;
  onExpire: () => void;
}) {
  const [left, setLeft] = useState(() => secondsLeft(deadline));
  const [announcement, setAnnouncement] = useState('');
  const lastLeft = useRef(left);

  useEffect(() => {
    const update = () => setLeft(secondsLeft(deadline));
    const timer = setInterval(update, 500);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [deadline]);

  useEffect(() => {
    if (isResumed) setAnnouncement(`Đang làm tiếp bài dở, còn khoảng ${Math.ceil(secondsLeft(deadline) / 60)} phút.`);
  }, [isResumed, deadline]);

  useEffect(() => {
    if (left === 0) return onExpire();
    const passed = ANNOUNCED.filter((mark) => lastLeft.current > mark && left <= mark).pop();
    if (passed) setAnnouncement(`Còn ${passed / 60} phút.`);
    lastLeft.current = left;
  }, [left, onExpire]);

  const isShort = left <= 60;
  const Icon = isShort ? TriangleAlert : Clock;
  return (
    <div
      className={cn(
        'sticky top-[calc(4rem+var(--notice-height))] z-30 flex items-center justify-center gap-2 rounded-b-xl border border-t-0 px-4 py-2 text-sm font-semibold shadow-sm',
        isShort ? 'border-warning-line bg-warning-soft text-warning' : 'border-line bg-raised text-ink'
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span role="timer">
        Còn lại{' '}
        <span className="tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </span>
      </span>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
