// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, bảng số câu dùng lúc làm bài và lúc xem kết quả

import { Check, Flag, Minus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Each looks different also without color: a filled or a dashed cell, or an icon. */
const STATES = {
  done: { label: 'đã làm', text: 'Đã làm', className: 'border-accent bg-accent text-on-accent', Icon: null },
  blank: { label: 'chưa làm', text: 'Chưa làm', className: 'border-dashed border-line-strong text-ink-soft', Icon: null },
  correct: { label: 'đúng', text: 'Đúng', className: 'border-success-line bg-success-soft text-success', Icon: Check },
  wrong: { label: 'sai', text: 'Sai', className: 'border-danger-line bg-danger-soft text-danger', Icon: X },
  skipped: { label: 'bỏ trống', text: 'Bỏ trống', className: 'border-dashed border-line-strong text-ink-soft', Icon: Minus },
};

export type QuestionState = keyof typeof STATES;

export interface QuestionCell {
  id: string;
  /** Null when it is not known, and then nothing is said about it. */
  state: QuestionState | null;
  isFlagged?: boolean;
  isCurrent?: boolean;
}

const cellClass = 'relative flex items-center justify-center rounded-lg border text-sm font-semibold tabular-nums';

/** The numbers of all questions, to see how each one stands and to go there. */
export function QuestionGrid({ cells, onPick }: { cells: QuestionCell[]; onPick: (index: number) => void }) {
  const isDuringAttempt = cells.some((cell) => cell.state === 'done' || cell.state === 'blank');
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-soft">
        {(isDuringAttempt ? (['done', 'blank'] as const) : (['correct', 'wrong', 'skipped'] as const)).map((state) => {
          const { text, className, Icon } = STATES[state];
          return (
            <li key={state} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn(cellClass, 'h-5 w-5', className)}>
                {Icon && <Icon className="h-3 w-3" />}
              </span>
              {text}
            </li>
          );
        })}
        {isDuringAttempt && (
          <li className="flex items-center gap-1.5">
            <Flag aria-hidden="true" className="h-4 w-4 fill-current text-warning" /> Đánh dấu
          </li>
        )}
      </ul>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2.5">
        {cells.map(({ id, state, isFlagged, isCurrent }, index) => {
          const look = state && STATES[state];
          const Icon = look?.Icon;
          return (
            <button
              key={id}
              type="button"
              aria-current={isCurrent || undefined}
              aria-label={[`Câu ${index + 1}`, look?.label, isFlagged && 'đánh dấu'].filter(Boolean).join(', ')}
              onClick={() => onPick(index)}
              className={cn(
                cellClass,
                'h-11 gap-0.5',
                look?.className ?? 'border-line-strong text-ink',
                isCurrent && 'ring-2 ring-ink ring-offset-2 ring-offset-surface'
              )}
            >
              {index + 1}
              {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />}
              {isFlagged && (
                <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 rounded-full bg-surface p-0.5 text-warning">
                  <Flag className="h-3.5 w-3.5 fill-current" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
