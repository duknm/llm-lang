// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hiện được hạn nộp thay cho giờ còn lại khi còn xa
// 2026-12-28: thành nhãn nhỏ trên thanh đầu của trang làm quiz và trong khung quiz của bài học
// 2026-12-28: tạo file

import { useEffect, useRef, useState } from 'react';
import { Clock, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Seconds left at which a screen reader says so. Never every second. */
const ANNOUNCED = [300, 60];

const secondsLeft = (deadline: number) => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

/**
 * Counts down to `deadline`. Always worked out from the current time, because the
 * timers of a tab in the background are slowed down or stopped.
 */
export function QuizClock({
  deadline,
  isResumed,
  farText,
  onExpire,
}: {
  deadline: number;
  /** The attempt was started before this page was opened. */
  isResumed: boolean;
  /** Instead of the countdown, as long as more than an hour is left. */
  farText?: string;
  onExpire: () => void;
}) {
  const [left, setLeft] = useState(() => secondsLeft(deadline));
  const [announcement, setAnnouncement] = useState('');
  const lastLeft = useRef(left);
  const isFar = farText !== undefined && left > 3600;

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
    if (isResumed && !isFar) setAnnouncement(`Đang làm tiếp bài dở, còn khoảng ${Math.ceil(secondsLeft(deadline) / 60)} phút.`);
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
        'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold',
        isShort ? 'border-warning-line bg-warning-soft text-warning' : 'border-line bg-raised text-ink'
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {isFar ? (
        <span>{farText}</span>
      ) : (
        <span role="timer">
          Còn lại{' '}
          <span className="tabular-nums">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        </span>
      )}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
