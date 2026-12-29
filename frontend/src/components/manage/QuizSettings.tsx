// LỊCH SỬ THAY ĐỔI
// 2026-12-29: số quá lớn tính là số sai; khóa được nút "Xóa quiz"
// 2026-12-29: tạo file, mục "Thông tin chung" của trang soạn quiz (tách từ QuizEditor)

import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { FieldProblem } from '@/components/manage/FieldProblem';
import { Button, Input } from '@/components/ui/primitives';
import { MAX_TIME_LIMIT } from '@/lib/quizForm';
import type { QuizForm, QuizProblem } from '@/lib/quizForm';

/**
 * 0, which is never allowed, for something that is no number ("-", "1e") or too big for one ("1e309"). An empty value
 * alone would hide that.
 */
const readNumber = (input: HTMLInputElement) => {
  if (input.value === '' && !input.validity.badInput) return null;
  const number = Number(input.value);
  return input.validity.badInput || !Number.isFinite(number) ? 0 : number;
};

/** What belongs to the whole quiz. `children`: the panels that add many questions at once. */
export function QuizSettings({
  form,
  problems,
  knowsPassages,
  onChange,
  onDelete,
  isDeleteLocked,
  children,
}: {
  form: QuizForm;
  /** Of these settings. */
  problems: QuizProblem[];
  /** False for an older API, which would lose passages and the time limit. */
  knowsPassages: boolean;
  onChange: (changes: Partial<Pick<QuizForm, 'passPercent' | 'timeLimit'>>) => void;
  /** Missing while there is no quiz yet. */
  onDelete?: () => void;
  isDeleteLocked: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="quiz-settings" className="space-y-5">
      <h2 id="quiz-settings" data-field="heading" tabIndex={-1} className="rounded text-lg font-bold text-ink">
        Thông tin chung
      </h2>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <label className="block space-y-1 text-sm font-medium">
          <span>Ngưỡng đạt (%)</span>
          <FieldProblem field="passPercent" problems={problems}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min={1}
                max={100}
                className="h-11 w-40 md:h-9"
                value={form.passPercent || ''}
                onChange={(e) => onChange({ passPercent: readNumber(e.target) ?? 0 })}
              />
            )}
          </FieldProblem>
        </label>
        {knowsPassages && (
          <label className="block space-y-1 text-sm font-medium">
            <span>Giới hạn thời gian (phút)</span>
            <FieldProblem field="timeLimit" problems={problems}>
              {(props) => (
                <Input
                  {...props}
                  type="number"
                  min={1}
                  max={MAX_TIME_LIMIT}
                  className="h-11 w-40 md:h-9"
                  placeholder="Không giới hạn"
                  value={form.timeLimit ?? ''}
                  onChange={(e) => onChange({ timeLimit: readNumber(e.target) })}
                />
              )}
            </FieldProblem>
          </label>
        )}
      </div>
      <p className="text-xs text-ink-muted">
        Trong {knowsPassages && 'bài đọc, '}câu hỏi, lựa chọn và giải thích: <code>[u]chữ[/u]</code> là gạch chân,{' '}
        <code>[b]chữ[/b]</code> là in đậm.
      </p>
      {children}
      {onDelete && (
        <div className="border-t border-line pt-4">
          <Button
            variant="ghost"
            className="-ml-3 h-11 px-3 text-danger hover:text-danger md:h-9"
            disabled={isDeleteLocked}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" /> Xóa quiz
          </Button>
        </div>
      )}
    </section>
  );
}
