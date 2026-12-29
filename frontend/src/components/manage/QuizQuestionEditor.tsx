// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo chưa có đáp án đúng nối vào nút chọn đầu tiên
// 2026-12-29: tạo file, soạn một câu hỏi (tách từ QuizEditor), lời báo nằm ngay dưới ô cần sửa

import { Fragment, useId } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { FieldProblem } from '@/components/manage/FieldProblem';
import { MarkPreview } from '@/components/MarkPreview';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Select, Textarea } from '@/components/ui/primitives';
import { MAX_OPTIONS, MIN_OPTIONS } from '@/lib/quizForm';
import type { PassageDraft, QuestionDraft, QuizProblem } from '@/lib/quizForm';
import { languageTextProps } from '@/lib/utils';
import type { Language, QuizQuestionType } from '@/types/api';

const ICON_BUTTON = 'h-11 w-11 shrink-0 px-0 md:h-9 md:w-9';

/** One question of the quiz editor. Give it the key of the question as `key`. */
export function QuizQuestionEditor({
  draft,
  number,
  passages,
  problems,
  remarks,
  canMoveUp,
  canMoveDown,
  canDelete,
  language,
  onChange,
  onAssign,
  onMove,
  onDelete,
}: {
  draft: QuestionDraft;
  number: number;
  /** Those it can belong to, in the order shown. */
  passages: PassageDraft[];
  /** Of this question. */
  problems: QuizProblem[];
  /** What an imported file left to check here. */
  remarks: string[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  language: Language | undefined;
  onChange: (changes: Partial<QuestionDraft>) => void;
  onAssign: (passageKey: number | null) => void;
  onMove: (offset: 1 | -1) => void;
  onDelete: () => void;
}) {
  const textProps = languageTextProps(language);
  const noAnswer = problems.find((problem) => problem.field === 'correct');
  const noAnswerId = useId();

  return (
    <section aria-labelledby={`question-${draft.key}`} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`question-${draft.key}`} data-field="heading" tabIndex={-1} className="mr-auto rounded text-lg font-bold text-ink">
          Câu {number}
        </h2>
        <Button
          variant="ghost"
          className={ICON_BUTTON}
          aria-label={`Đưa câu ${number} lên`}
          data-field="move-up"
          disabled={!canMoveUp}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          className={ICON_BUTTON}
          aria-label={`Đưa câu ${number} xuống`}
          data-field="move-down"
          disabled={!canMoveDown}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          className={`${ICON_BUTTON} text-danger hover:text-danger`}
          aria-label={`Xóa câu ${number}`}
          disabled={!canDelete}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {remarks.map((reason) => (
        <StatusText key={reason} tone="warning">
          Cần xem lại sau khi nhập từ file: {reason}
        </StatusText>
      ))}

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          aria-label={`Loại câu ${number}`}
          className="h-11 self-end md:h-9"
          value={draft.type}
          onChange={(e) => onChange({ type: e.target.value as QuizQuestionType })}
        >
          <option value="SingleChoice">Chọn một đáp án</option>
          <option value="TypedAnswer">Gõ đáp án</option>
        </Select>
        {passages.length > 0 && (
          <label className="block min-w-0 space-y-1 text-xs font-semibold">
            <span>Thuộc bài đọc</span>
            <Select
              className="h-11 font-normal md:h-9"
              value={draft.passageKey ?? ''}
              onChange={(e) => onAssign(e.target.value === '' ? null : Number(e.target.value))}
            >
              <option value="">Không thuộc bài đọc nào</option>
              {passages.map((passage, index) => (
                <option key={passage.key} value={passage.key}>
                  Bài đọc {index + 1}
                  {passage.title && `: ${passage.title}`}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      <label className="block space-y-1 text-xs font-semibold">
        <span>Câu hỏi</span>
        <FieldProblem field="prompt" problems={problems}>
          {(props) => (
            <Textarea
              {...textProps}
              {...props}
              rows={3}
              className="min-h-0 font-normal"
              maxLength={1000}
              value={draft.prompt}
              onChange={(e) => onChange({ prompt: e.target.value })}
            />
          )}
        </FieldProblem>
        <MarkPreview text={draft.prompt} />
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Chữ để đọc thành tiếng (tùy chọn, dùng cho câu nghe)</span>
        <Input
          {...textProps}
          className="h-11 font-normal md:h-9"
          maxLength={500}
          value={draft.audioText}
          onChange={(e) => onChange({ audioText: e.target.value })}
        />
      </label>

      {draft.type === 'SingleChoice' ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold">Lựa chọn (đánh dấu đáp án đúng)</p>
          {draft.options.map((option, index) => (
            <Fragment key={index}>
              <div className="flex items-center gap-1 md:gap-2">
                {/* The label is what a finger hits. */}
                <label className="flex h-11 w-11 shrink-0 items-center justify-center md:h-9 md:w-6">
                  <input
                    type="radio"
                    name={`correct-${draft.key}`}
                    data-field={index === 0 ? 'correct' : undefined}
                    aria-label={`Câu ${number}: lựa chọn ${index + 1} là đáp án đúng`}
                    aria-invalid={noAnswer ? true : undefined}
                    aria-describedby={noAnswer && index === 0 ? noAnswerId : undefined}
                    className="h-4 w-4"
                    checked={draft.correctOption === index}
                    onChange={() => onChange({ correctOption: index })}
                  />
                </label>
                <div className="min-w-0 flex-1 space-y-1">
                  <FieldProblem field={`option-${index}`} problems={problems}>
                    {(props) => (
                      <Input
                        {...textProps}
                        {...props}
                        aria-label={`Câu ${number}: lựa chọn ${index + 1}`}
                        className="h-11 md:h-9"
                        maxLength={300}
                        value={option}
                        onChange={(e) =>
                          onChange({ options: draft.options.map((o, i) => (i === index ? e.target.value : o)) })
                        }
                      />
                    )}
                  </FieldProblem>
                </div>
                <Button
                  variant="ghost"
                  className={ICON_BUTTON}
                  aria-label={`Câu ${number}: xóa lựa chọn ${index + 1}`}
                  disabled={draft.options.length <= MIN_OPTIONS}
                  onClick={() =>
                    onChange({
                      options: draft.options.filter((_, i) => i !== index),
                      correctOption:
                        draft.correctOption === index ? -1 : draft.correctOption - (draft.correctOption > index ? 1 : 0),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <MarkPreview text={option} />
            </Fragment>
          ))}
          {noAnswer && <StatusText id={noAnswerId} tone="danger">{noAnswer.message}</StatusText>}
          <Button
            variant="outline"
            className="h-11 md:h-9"
            disabled={draft.options.length >= MAX_OPTIONS}
            onClick={() => onChange({ options: [...draft.options, ''] })}
          >
            <Plus className="h-3.5 w-3.5" /> Thêm lựa chọn
          </Button>
        </div>
      ) : (
        <label className="block space-y-1 text-xs font-semibold">
          <span>Đáp án được chấp nhận (mỗi dòng một đáp án, tối đa 10)</span>
          <FieldProblem field="typedAnswers" problems={problems}>
            {(props) => (
              <Textarea
                {...textProps}
                {...props}
                rows={2}
                className="min-h-0 font-normal"
                value={draft.typedAnswers}
                onChange={(e) => onChange({ typedAnswers: e.target.value })}
              />
            )}
          </FieldProblem>
          <span className="block font-normal text-ink-muted">
            Không phân biệt hoa thường, khoảng trắng thừa và dấu . ! ? ở cuối, nhưng phân biệt dấu thanh.
          </span>
        </label>
      )}

      <label className="block space-y-1 text-xs font-semibold">
        <span>Giải thích (tùy chọn, hiện sau khi nộp)</span>
        <Textarea
          rows={2}
          className="min-h-0 font-normal"
          maxLength={2000}
          value={draft.explanation}
          onChange={(e) => onChange({ explanation: e.target.value })}
        />
        <MarkPreview text={draft.explanation} />
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Từ được kiểm tra (tùy chọn, người học không thấy)</span>
        <Input
          {...textProps}
          className="h-11 font-normal md:h-9"
          maxLength={200}
          value={draft.wordText}
          onChange={(e) => onChange({ wordText: e.target.value })}
        />
      </label>
    </section>
  );
}
