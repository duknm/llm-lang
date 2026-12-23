// LỊCH SỬ THAY ĐỔI
// 2026-12-24: nhiều lỗi khi lưu là một danh sách ul
// 2026-12-24: màu theo vai trò, câu báo lỗi có icon
// 2026-12-24: networkMode đặt chung trong App
// 2026-12-23: khóa cửa sổ khi đang lưu hoặc xóa quiz
// 2026-12-23: thêm nút tạo câu hỏi từ danh sách từ và ô từ được kiểm tra
// 2026-12-23: gửi version đã tải khi lưu
// 2026-12-23: tạo file

import { useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage, itemErrorMessages } from '@/api/client';
import { QuizGeneratorPanel } from '@/components/QuizGeneratorPanel';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui/primitives';
import { languageTextProps } from '@/lib/utils';
import type { Language, ManageQuiz, QuizQuestionType, UpsertQuizInput } from '@/types/api';

/** Shared by saving and deleting. */
const changeKey = (lessonId: string) => ['change-quiz', lessonId];

const DEFAULT_PASS_PERCENT = 80;
const MAX_QUESTIONS = 100;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

/** Keeps the fields of both types, so switching the type back and forth loses nothing. */
interface QuestionDraft {
  key: number;
  id?: string;
  type: QuizQuestionType;
  prompt: string;
  audioText: string;
  options: string[];
  /** Index in `options`, -1 when not chosen yet. */
  correctOption: number;
  /** One accepted answer per line. */
  typedAnswers: string;
  explanation: string;
  wordText: string;
}

function toDraft(q: UpsertQuizInput['questions'][number], key: number): QuestionDraft {
  return {
    key,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    audioText: q.audioText ?? '',
    options: q.type === 'SingleChoice' ? q.options : ['', ''],
    correctOption: q.type === 'SingleChoice' ? q.options.indexOf(q.answers[0]) : -1,
    typedAnswers: q.type === 'TypedAnswer' ? q.answers.join('\n') : '',
    explanation: q.explanation ?? '',
    wordText: q.wordText ?? '',
  };
}

function emptyDraft(key: number): QuestionDraft {
  return {
    key,
    type: 'SingleChoice',
    prompt: '',
    audioText: '',
    options: ['', ''],
    correctOption: -1,
    typedAnswers: '',
    explanation: '',
    wordText: '',
  };
}

/** A new question in which nothing was typed yet. */
function isBlank(d: QuestionDraft): boolean {
  return !d.id && ![d.prompt, d.audioText, ...d.options, d.typedAnswers, d.explanation, d.wordText].some((text) => text.trim());
}

function toInput(version: number | null, passPercent: number, drafts: QuestionDraft[]): UpsertQuizInput {
  return {
    version,
    passPercent,
    questions: drafts.map((d) => {
      const isChoice = d.type === 'SingleChoice';
      return {
        id: d.id,
        type: d.type,
        prompt: d.prompt,
        audioText: d.audioText || null,
        options: isChoice ? d.options : [],
        answers: isChoice
          ? d.options.filter((_, index) => index === d.correctOption)
          : d.typedAnswers.split('\n').filter((line) => line.trim()),
        explanation: d.explanation || null,
        wordText: d.wordText || null,
      };
    }),
  };
}

function QuestionEditor({
  draft,
  number,
  isLast,
  canDelete,
  language,
  onChange,
  onMove,
  onDelete,
}: {
  draft: QuestionDraft;
  number: number;
  isLast: boolean;
  canDelete: boolean;
  language: Language | undefined;
  onChange: (changes: Partial<QuestionDraft>) => void;
  onMove: (offset: 1 | -1) => void;
  onDelete: () => void;
}) {
  const textProps = languageTextProps(language);

  return (
    <fieldset className="min-w-0 rounded-xl border border-line p-4 space-y-3">
      <legend className="px-1 text-sm font-semibold">Câu {number}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select
          aria-label={`Loại câu ${number}`}
          className="w-52"
          value={draft.type}
          onChange={(e) => onChange({ type: e.target.value as QuizQuestionType })}
        >
          <option value="SingleChoice">Chọn một đáp án</option>
          <option value="TypedAnswer">Gõ đáp án</option>
        </Select>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Đưa câu ${number} lên`}
            disabled={number === 1}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Đưa câu ${number} xuống`}
            disabled={isLast}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-danger hover:text-danger"
            aria-label={`Xóa câu ${number}`}
            disabled={!canDelete}
            onClick={onDelete}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <label className="block space-y-1 text-xs font-semibold">
        <span>Câu hỏi</span>
        <Textarea
          {...textProps}
          required
          rows={2}
          className="min-h-0 font-normal"
          maxLength={1000}
          value={draft.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
        />
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Chữ để đọc thành tiếng (tùy chọn, dùng cho câu nghe)</span>
        <Input
          {...textProps}
          className="font-normal"
          maxLength={500}
          value={draft.audioText}
          onChange={(e) => onChange({ audioText: e.target.value })}
        />
      </label>

      {draft.type === 'SingleChoice' ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold">Lựa chọn (đánh dấu đáp án đúng)</p>
          {draft.options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name={`correct-${draft.key}`}
                aria-label={`Câu ${number}: lựa chọn ${index + 1} là đáp án đúng`}
                checked={draft.correctOption === index}
                onChange={() => onChange({ correctOption: index })}
              />
              <Input
                {...textProps}
                required
                aria-label={`Câu ${number}: lựa chọn ${index + 1}`}
                maxLength={300}
                value={option}
                onChange={(e) => onChange({ options: draft.options.map((o, i) => (i === index ? e.target.value : o)) })}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Câu ${number}: xóa lựa chọn ${index + 1}`}
                disabled={draft.options.length <= MIN_OPTIONS}
                onClick={() =>
                  onChange({
                    options: draft.options.filter((_, i) => i !== index),
                    correctOption:
                      draft.correctOption === index
                        ? -1
                        : draft.correctOption - (draft.correctOption > index ? 1 : 0),
                  })
                }
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={draft.options.length >= MAX_OPTIONS}
            onClick={() => onChange({ options: [...draft.options, ''] })}
          >
            <Plus className="w-3.5 h-3.5" /> Thêm lựa chọn
          </Button>
        </div>
      ) : (
        <label className="block space-y-1 text-xs font-semibold">
          <span>Đáp án được chấp nhận (mỗi dòng một đáp án, tối đa 10)</span>
          <Textarea
            {...textProps}
            required
            rows={2}
            className="min-h-0 font-normal"
            value={draft.typedAnswers}
            onChange={(e) => onChange({ typedAnswers: e.target.value })}
          />
          <span className="block font-normal text-ink-muted">
            Không phân biệt hoa thường và khoảng trắng thừa, nhưng phân biệt dấu thanh.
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
      </label>
      <label className="block space-y-1 text-xs font-semibold">
        <span>Từ được kiểm tra (tùy chọn, người học không thấy)</span>
        <Input
          {...textProps}
          className="font-normal"
          maxLength={200}
          value={draft.wordText}
          onChange={(e) => onChange({ wordText: e.target.value })}
        />
      </label>
    </fieldset>
  );
}

function QuizEditorForm({
  lessonId,
  quiz,
  language,
  onDirty,
  onDone,
}: {
  lessonId: string;
  quiz: ManageQuiz | null;
  language: Language | undefined;
  onDirty: () => void;
  onDone: (message: string) => void;
}) {
  const [passPercent, setPassPercent] = useState(quiz?.passPercent ?? DEFAULT_PASS_PERCENT);
  const [drafts, setDrafts] = useState(() => quiz?.questions.map(toDraft) ?? [emptyDraft(0)]);
  const nextKey = useRef(drafts.length);

  const save = useMutation({
    mutationKey: changeKey(lessonId),
    mutationFn: () => apiClient.saveQuiz(lessonId, toInput(quiz?.version ?? null, passPercent, drafts)),
    onSuccess: () => onDone('Đã lưu quiz.'),
  });
  const remove = useMutation({
    mutationKey: changeKey(lessonId),
    mutationFn: () => apiClient.deleteQuiz(lessonId),
    onSuccess: () => onDone('Đã xóa quiz.'),
  });
  const isPending = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  const update = (change: (prev: QuestionDraft[]) => QuestionDraft[]) => {
    onDirty();
    setDrafts(change);
  };

  const written = drafts.filter((d) => !isBlank(d));

  return (
    <div className="space-y-4">
      {/* Outside the form: Enter in this panel must not save the quiz. */}
      <QuizGeneratorPanel
        lessonId={lessonId}
        existing={toInput(null, passPercent, written).questions}
        room={MAX_QUESTIONS - written.length}
        onGenerate={(questions) => {
          const added = questions.map((q) => toDraft(q, nextKey.current++));
          update((prev) => [...prev.filter((d) => !isBlank(d)), ...added]);
        }}
      />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPending) return;
          remove.reset();
          save.mutate();
        }}
      >
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span>Ngưỡng đạt (%)</span>
          <Input
            required
            type="number"
            min={1}
            max={100}
            className="w-24"
            value={passPercent || ''}
            onChange={(e) => {
              onDirty();
              setPassPercent(Number(e.target.value));
            }}
          />
        </label>

        {drafts.map((draft, index) => (
          <QuestionEditor
            key={draft.key}
            draft={draft}
            number={index + 1}
            isLast={index === drafts.length - 1}
            canDelete={drafts.length > 1}
            language={language}
            onChange={(changes) => update((prev) => prev.map((d) => (d.key === draft.key ? { ...d, ...changes } : d)))}
            onMove={(offset) =>
              update((prev) => {
                const next = [...prev];
                [next[index], next[index + offset]] = [next[index + offset], next[index]];
                return next;
              })
            }
            onDelete={() => update((prev) => prev.filter((d) => d.key !== draft.key))}
          />
        ))}

        <Button
          type="button"
          variant="outline"
          disabled={drafts.length >= MAX_QUESTIONS}
          onClick={() => {
            const key = nextKey.current++;
            update((prev) => [...prev, emptyDraft(key)]);
          }}
        >
          <Plus className="w-4 h-4" /> Thêm câu hỏi
        </Button>

        {error && (
          <StatusText tone="danger" role="alert">
            <ul className="space-y-1">
              {itemErrorMessages(error, 'Không lưu được quiz. Vui lòng thử lại.', 'Câu').map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </StatusText>
        )}

        <div className="flex flex-wrap justify-between gap-2">
          {quiz ? (
            <Button
              type="button"
              variant="ghost"
              className="text-danger hover:text-danger"
              disabled={isPending}
              onClick={() => {
                if (
                  window.confirm(
                    'Xóa quiz của bài này? Toàn bộ kết quả làm quiz của người học cũng bị xóa. Bài đã hoàn thành vẫn giữ nguyên.'
                  )
                ) {
                  save.reset();
                  remove.mutate();
                }
              }}
            >
              <Trash2 className="w-4 h-4" /> Xóa quiz
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={isPending}>
            {save.isPending ? 'Đang lưu...' : 'Lưu quiz'}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Edits the whole quiz of one lesson. Mount it to open it. */
export function QuizEditor({
  lesson,
  language,
  onClose,
  onDone,
}: {
  lesson: { id: string; title: string };
  language: Language | undefined;
  onClose: () => void;
  /** Called with a message after the quiz was saved or deleted. */
  onDone: (message: string) => void;
}) {
  const isDirty = useRef(false);
  const isSaving = useIsMutating({ mutationKey: changeKey(lesson.id) }) > 0;
  // Loaded once per opening: a background reload must not replace what is being typed.
  const quiz = useQuery({
    queryKey: ['manage-quiz', lesson.id],
    queryFn: () => apiClient.getManageQuiz(lesson.id),
    staleTime: Infinity,
    gcTime: 0,
  });

  return (
    <Modal
      open
      onClose={() => {
        if (!isDirty.current || window.confirm('Đóng mà không lưu quiz?')) onClose();
      }}
      title={`Quiz: ${lesson.title}`}
      maxWidth="max-w-3xl"
      isBusy={isSaving}
    >
      {quiz.isLoading ? (
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Đang tải quiz...
        </p>
      ) : quiz.data === undefined ? (
        <div className="py-8 text-center space-y-3">
          <StatusText tone="danger" role="alert" className="justify-center">
            {getUserErrorMessage(quiz.error, 'Không tải được quiz.')}
          </StatusText>
          <Button variant="outline" size="sm" disabled={quiz.isFetching} onClick={() => void quiz.refetch()}>
            Tải lại
          </Button>
        </div>
      ) : (
        <QuizEditorForm
          lessonId={lesson.id}
          quiz={quiz.data}
          language={language}
          onDirty={() => {
            isDirty.current = true;
          }}
          onDone={onDone}
        />
      )}
    </Modal>
  );
}
