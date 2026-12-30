// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm bài về nhà và nút Giao bài này
// 2026-12-29: tạo file, một dòng của tab Bài tập

import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Pencil, Send } from 'lucide-react';
import { ABOVE_COVER, COVERS_CARD } from '@/components/CourseCard';
import { ProgressBar, buttonClass } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

/** One exercise of a class. The whole row opens `to`; `edit` is a button of its own at the end. */
export function ExerciseRow({
  title, note, to, doneCount, doneLabel = 'đã làm', learnerCount, progressNote, averagePercent, passedCount, isDraft = false, edit, assign,
}: {
  title: string;
  /** Under the title. */
  note: ReactNode;
  to: string;
  doneCount: number;
  /** After "3/7". */
  doneLabel?: string;
  learnerCount: number;
  /** Under the bar. */
  progressNote?: string;
  /** Null before anyone has done it. */
  averagePercent: number | null;
  /** Missing for homework: the list does not know. */
  passedCount?: number;
  /** Not given to anyone yet, so there are no numbers. */
  isDraft?: boolean;
  edit: { to: string; label: string };
  /** Gives this quiz as homework. */
  assign?: { to: string };
}) {
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-3 text-sm hover:bg-raised lg:grid-cols-[minmax(0,1fr)_13rem_4.5rem_3.5rem_auto]">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <Link to={to} className={`break-words font-semibold text-ink hover:text-accent-text ${COVERS_CARD} after:rounded-none`}>
          {title}
        </Link>
        <div className="text-xs text-ink-muted">{note}</div>
      </div>
      <div className={cn('col-span-2 lg:col-span-1', isDraft && 'hidden lg:block')}>
        {!isDraft && (
          <div className="flex items-center gap-3">
            <ProgressBar value={learnerCount > 0 ? (doneCount * 100) / learnerCount : 0} className="flex-1 border border-line" />
            <span className="shrink-0 text-xs tabular-nums text-ink-soft">
              {doneCount}/{learnerCount} {doneLabel}
            </span>
          </div>
        )}
        {progressNote && <p className="mt-1 text-xs font-medium text-warning">{progressNote}</p>}
      </div>
      <div className={cn('flex gap-x-5 text-xs text-ink-muted lg:contents lg:text-right', assign && 'col-span-2')}>
        {averagePercent === null ? (
          <p className="lg:col-span-2">{isDraft ? 'Chưa giao' : 'Chưa có điểm'}</p>
        ) : (
          <>
            <p className={cn(passedCount === undefined && 'lg:col-span-2')}>
              <strong className="text-sm tabular-nums text-ink lg:block">{averagePercent}%</strong> trung bình
            </p>
            {passedCount !== undefined && (
              <p>
                <strong className="text-sm tabular-nums text-ink lg:block">
                  {passedCount}/{doneCount}
                </strong>{' '}
                đạt
              </p>
            )}
          </>
        )}
      </div>
      <div className={cn('flex gap-2', assign && 'col-span-2 lg:col-span-1')}>
        {assign && (
          <Link to={assign.to} className={buttonClass('outline', 'sm', `h-11 flex-1 whitespace-nowrap lg:h-9 ${ABOVE_COVER}`)}>
            <Send aria-hidden="true" className="h-3.5 w-3.5" /> Giao bài này
            <span className="sr-only">: {title}</span>
          </Link>
        )}
        <Link to={edit.to} className={buttonClass('outline', 'sm', cn('h-11 whitespace-nowrap lg:h-9', ABOVE_COVER, assign && 'flex-1'))}>
          <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> {edit.label}
          <span className="sr-only">: {title}</span>
        </Link>
      </div>
    </li>
  );
}
