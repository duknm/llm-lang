// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { MarkPreview } from '@/components/MarkPreview';
import { Button, Input, Textarea } from '@/components/ui/primitives';
import { languageTextProps } from '@/lib/utils';
import type { Language } from '@/types/api';

export interface PassageDraft {
  key: number;
  id?: string;
  title: string;
  content: string;
  source: string;
}

/** One passage in the quiz editor. Its questions follow it as cards of their own. */
export function QuizPassageEditor({
  passage,
  number,
  range,
  canMoveUp,
  canMoveDown,
  canAddQuestion,
  language,
  onChange,
  onMove,
  onDelete,
  onAddQuestion,
}: {
  passage: PassageDraft;
  number: number;
  /** "câu 23 đến 28", or null without questions. */
  range: string | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canAddQuestion: boolean;
  language: Language | undefined;
  onChange: (changes: Partial<PassageDraft>) => void;
  onMove: (offset: 1 | -1, button: HTMLElement) => void;
  onDelete: () => void;
  onAddQuestion: () => void;
}) {
  const textProps = languageTextProps(language);
  return (
    <fieldset className="min-w-0 rounded-xl border border-accent-text bg-raised p-4 space-y-3">
      <legend className="rounded-md bg-surface px-2 text-sm font-semibold">Bài đọc {number}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-soft">
          {range ? `Dùng cho ${range}.` : 'Chưa có câu hỏi nào, cần ít nhất một câu.'}
        </p>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Đưa bài đọc ${number} và các câu của nó lên`}
            disabled={!canMoveUp}
            onClick={(e) => onMove(-1, e.currentTarget)}
          >
            <ArrowUp className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Đưa bài đọc ${number} và các câu của nó xuống`}
            disabled={!canMoveDown}
            onClick={(e) => onMove(1, e.currentTarget)}
          >
            <ArrowDown className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-danger hover:text-danger"
            aria-label={`Xóa bài đọc ${number}`}
            onClick={onDelete}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <label className="block space-y-1 text-xs font-semibold">
        <span>Tiêu đề (tùy chọn)</span>
        <Input
          {...textProps}
          className="font-normal"
          maxLength={200}
          value={passage.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <MarkPreview text={passage.title} />
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Nội dung bài đọc</span>
        <Textarea
          {...textProps}
          required
          rows={8}
          className="font-normal"
          maxLength={10_000}
          value={passage.content}
          onChange={(e) => onChange({ content: e.target.value })}
        />
        <MarkPreview text={passage.content} />
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Nguồn (tùy chọn)</span>
        <Input
          className="font-normal"
          maxLength={300}
          value={passage.source}
          onChange={(e) => onChange({ source: e.target.value })}
        />
      </label>
      <Button type="button" variant="outline" size="sm" disabled={!canAddQuestion} onClick={onAddQuestion}>
        <Plus className="w-3.5 h-3.5" /> Thêm câu vào bài đọc này
      </Button>
    </fieldset>
  );
}
