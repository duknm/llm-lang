// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nút chèn hình
// 2026-12-30: hàng nút chèn công thức
// 2026-12-29: chuyển vào components/manage, mỗi lần soạn một bài đọc; lời báo nằm ngay dưới ô cần sửa
// 2026-12-28: tạo file

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { FieldProblem } from '@/components/manage/FieldProblem';
import { InsertBar } from '@/components/manage/InsertBar';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Textarea } from '@/components/ui/primitives';
import type { PictureUploads } from '@/lib/pictureUpload';
import type { PassageDraft, QuizProblem } from '@/lib/quizForm';
import { languageTextProps } from '@/lib/utils';
import type { Language } from '@/types/api';

const ICON_BUTTON = 'h-11 w-11 shrink-0 px-0 md:h-9 md:w-9';

/** One passage of the quiz editor. Give it the key of the passage as `key`. */
export function QuizPassageEditor({
  passage,
  number,
  range,
  problems,
  canMoveUp,
  canMoveDown,
  canAddQuestion,
  language,
  pictures,
  hasFormulaBar,
  onChange,
  onMove,
  onDelete,
  onAddQuestion,
}: {
  passage: PassageDraft;
  number: number;
  /** "câu 23 đến 28", or null without questions. */
  range: string | null;
  /** Of this passage. */
  problems: QuizProblem[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  canAddQuestion: boolean;
  language: Language | undefined;
  pictures: PictureUploads;
  hasFormulaBar: boolean;
  onChange: (changes: Partial<PassageDraft>) => void;
  onMove: (offset: 1 | -1) => void;
  onDelete: () => void;
  onAddQuestion: () => void;
}) {
  const textProps = languageTextProps(language);
  const noQuestion = problems.find((problem) => problem.field === 'addQuestion');
  return (
    <section aria-labelledby={`passage-${passage.key}`} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h2 id={`passage-${passage.key}`} data-field="heading" tabIndex={-1} className="rounded text-lg font-bold text-ink">
            Bài đọc {number}
          </h2>
          <p className="text-xs text-ink-soft">
            {range ? `Dùng cho ${range}.` : 'Chưa có câu hỏi nào, cần ít nhất một câu.'}
          </p>
        </div>
        <Button
          variant="ghost"
          className={ICON_BUTTON}
          aria-label={`Đưa bài đọc ${number} và các câu của nó lên`}
          data-field="move-up"
          disabled={!canMoveUp}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          className={ICON_BUTTON}
          aria-label={`Đưa bài đọc ${number} và các câu của nó xuống`}
          data-field="move-down"
          disabled={!canMoveDown}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          className={`${ICON_BUTTON} text-danger hover:text-danger`}
          aria-label={`Xóa bài đọc ${number}`}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <InsertBar pictures={pictures} hasFormulas={hasFormulaBar} />
      <label className="block space-y-1 text-xs font-semibold">
        <span>Tiêu đề (tùy chọn)</span>
        <FieldProblem field="title" markedText={passage.title}>
          {(props) => (
            <Input
              {...textProps}
              {...props}
              className="h-11 font-normal md:h-9"
              maxLength={200}
              value={passage.title}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          )}
        </FieldProblem>
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Nội dung bài đọc</span>
        <FieldProblem field="content" problems={problems} markedText={passage.content}>
          {(props) => (
            <Textarea
              {...textProps}
              {...props}
              rows={14}
              className="font-normal"
              maxLength={10_000}
              value={passage.content}
              onChange={(e) => onChange({ content: e.target.value })}
            />
          )}
        </FieldProblem>
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Nguồn (tùy chọn)</span>
        <Input
          className="h-11 font-normal md:h-9"
          maxLength={300}
          value={passage.source}
          onChange={(e) => onChange({ source: e.target.value })}
        />
      </label>
      {noQuestion && <StatusText tone="danger">{noQuestion.message}</StatusText>}
      <Button
        variant="outline"
        className="h-11 md:h-9"
        data-field="addQuestion"
        disabled={!canAddQuestion}
        onClick={onAddQuestion}
      >
        <Plus className="h-3.5 w-3.5" /> Thêm câu vào bài đọc này
      </Button>
    </section>
  );
}
