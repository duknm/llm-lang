// LỊCH SỬ THAY ĐỔI
// 2026-12-29: ô có thêm một dòng nhỏ (detail), vd phần trăm sai của cả lớp
// 2026-12-29: số của ô do nơi gọi đặt được, chú giải tách riêng để nhiều lưới dùng chung một chú giải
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
  /** Its place in the list when left out. */
  number?: number;
  /** Null when it is not known, and then nothing is said about it. */
  state: QuestionState | null;
  isFlagged?: boolean;
  isCurrent?: boolean;
  /** A second line under the number. `label` is how it is read out; `className` is the look of the cell. */
  detail?: { text: string; label: string; className: string };
}

const cellClass = 'relative flex items-center justify-center rounded-lg border text-sm font-semibold tabular-nums';

export function QuestionLegend({ isDuringAttempt }: { isDuringAttempt: boolean }) {
  return (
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
  );
}

/** The numbers of all questions, to see how each one stands and to go there. */
export function QuestionGrid({
  cells,
  hasLegend = true,
  onPick,
}: {
  cells: QuestionCell[];
  /** Without it, put a `QuestionLegend` on the page. */
  hasLegend?: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <div className="space-y-4">
      {hasLegend && (
        <QuestionLegend isDuringAttempt={cells.some((cell) => cell.state === 'done' || cell.state === 'blank')} />
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2.5">
        {cells.map(({ id, number, state, isFlagged, isCurrent, detail }, index) => {
          const shown = number ?? index + 1;
          const look = state && STATES[state];
          const Icon = look?.Icon;
          return (
            <button
              key={id}
              type="button"
              data-question={id}
              aria-current={isCurrent || undefined}
              aria-label={[`Câu ${shown}`, look?.label, detail?.label, isFlagged && 'đánh dấu'].filter(Boolean).join(', ')}
              onClick={() => onPick(index)}
              className={cn(
                cellClass,
                'h-11 gap-0.5',
                look?.className ?? detail?.className ?? 'border-line-strong text-ink',
                detail && 'h-12 flex-col gap-0 hover:border-current',
                isCurrent && 'ring-2 ring-ink ring-offset-2 ring-offset-surface'
              )}
            >
              {shown}
              {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />}
              {detail && <span className="text-xs font-normal">{detail.text}</span>}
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
