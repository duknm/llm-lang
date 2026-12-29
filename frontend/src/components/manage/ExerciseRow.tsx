// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, một dòng của tab Bài tập

import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { ABOVE_COVER, COVERS_CARD } from '@/components/CourseCard';
import { ProgressBar, buttonClass } from '@/components/ui/primitives';

/** One exercise of a class. The whole row opens `to`; `edit` is a button of its own at the end. */
export function ExerciseRow({ title, note, to, doneCount, learnerCount, averagePercent, passedCount, edit }: {
  title: string;
  /** Under the title. */
  note: string;
  to: string;
  doneCount: number;
  learnerCount: number;
  /** Null before anyone has done it. */
  averagePercent: number | null;
  passedCount: number;
  edit: { to: string; label: string };
}) {
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-3 text-sm hover:bg-raised lg:grid-cols-[minmax(0,1fr)_13rem_4.5rem_3.5rem_auto]">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <Link to={to} className={`break-words font-semibold text-ink hover:text-accent-text ${COVERS_CARD} after:rounded-none`}>
          {title}
        </Link>
        <p className="text-xs text-ink-muted">{note}</p>
      </div>
      <div className="col-span-2 flex items-center gap-3 lg:col-span-1">
        <ProgressBar value={learnerCount > 0 ? (doneCount * 100) / learnerCount : 0} className="flex-1 border border-line" />
        <span className="shrink-0 text-xs tabular-nums text-ink-soft">
          {doneCount}/{learnerCount} đã làm
        </span>
      </div>
      <div className="flex gap-x-5 text-xs text-ink-muted lg:contents lg:text-right">
        {averagePercent === null ? (
          <p className="lg:col-span-2">Chưa có điểm</p>
        ) : (
          <>
            <p>
              <strong className="text-sm tabular-nums text-ink lg:block">{averagePercent}%</strong> trung bình
            </p>
            <p>
              <strong className="text-sm tabular-nums text-ink lg:block">
                {passedCount}/{doneCount}
              </strong>{' '}
              đạt
            </p>
          </>
        )}
      </div>
      <Link to={edit.to} className={buttonClass('outline', 'sm', `h-11 lg:h-9 ${ABOVE_COVER}`)}>
        <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> {edit.label}
        <span className="sr-only">: {title}</span>
      </Link>
    </li>
  );
}
