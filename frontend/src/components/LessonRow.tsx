// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, một dòng bài học (tách từ CourseOutline), dùng ở mục lục của bài học và trang khóa học

import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Lock, Video } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LessonSummary } from '@/types/api';

/** A lesson in a list: a link, or only its name and `lockReason` when it cannot be opened. */
export const LessonRow = forwardRef<
  HTMLAnchorElement,
  {
    lesson: LessonSummary;
    lockReason: string | null;
    /** The lesson on screen. */
    isOpen?: boolean;
    /** The lesson to go on with, on a page that shows no lesson. */
    isNext?: boolean;
    onNavigate?: () => void;
  }
>(({ lesson, lockReason, isOpen = false, isNext = false, onNavigate }, ref) => {
  const rowClass = 'flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm';
  const Icon = lesson.isCompleted ? CheckCircle2 : lockReason ? Lock : Circle;
  const content = (
    <>
      <Icon
        aria-hidden="true"
        className={cn('h-4 w-4 shrink-0', lesson.isCompleted ? 'text-success' : 'text-ink-muted')}
      />
      <span className="min-w-0 flex-1 break-words">
        {lesson.title}
        {lesson.isCompleted && <span className="sr-only"> (đã xong)</span>}
        {lockReason && <span className="block text-xs text-ink-muted">{lockReason}</span>}
      </span>
      {lesson.videoUrl && (
        <span className="shrink-0 text-ink-muted" title="Có video bài giảng">
          <Video aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">Có video bài giảng</span>
        </span>
      )}
    </>
  );

  if (lockReason) return <div className={cn(rowClass, 'text-ink-muted')}>{content}</div>;
  return (
    <Link
      ref={ref}
      to={`/lessons/${lesson.id}`}
      aria-current={isOpen ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        rowClass,
        'transition-colors focus-visible:-outline-offset-2',
        isOpen || isNext ? 'bg-accent-soft font-semibold text-accent-text' : 'font-medium text-ink-soft hover:bg-raised'
      )}
    >
      {content}
      {isNext && <span className="shrink-0 text-xs">Đang học</span>}
    </Link>
  );
});
LessonRow.displayName = 'LessonRow';
