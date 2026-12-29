// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đang sửa dở mà rời trang (Back, menu, đăng xuất, đóng tab) thì hỏi trước
// 2026-12-29: nút "Câu N" đưa tiêu điểm tới khung câu hỏi có tên
// 2026-12-29: nhập đề từ Word, Excel; danh sách câu cần xem lại; câu chọn đáp án bắt buộc đánh dấu đáp án đúng
// 2026-12-28: chuyển MAX_QUESTIONS, MAX_PASSAGES sang lib/quizPassages
// 2026-12-28: soạn bài đọc dùng chung, giới hạn thời gian, xem trước chữ gạch chân và in đậm
// 2026-12-24: nhiều lỗi khi lưu là một danh sách ul
// 2026-12-24: màu theo vai trò, câu báo lỗi có icon
// 2026-12-24: networkMode đặt chung trong App
// 2026-12-23: khóa cửa sổ khi đang lưu hoặc xóa quiz
// 2026-12-23: thêm nút tạo câu hỏi từ danh sách từ và ô từ được kiểm tra
// 2026-12-23: gửi version đã tải khi lưu
// 2026-12-23: tạo file

import { Fragment, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage, itemErrorMessages } from '@/api/client';
import { ExamImportPanel, ExamReview } from '@/components/ExamImportPanel';
import { MarkPreview } from '@/components/MarkPreview';
import { QuizGeneratorPanel } from '@/components/QuizGeneratorPanel';
import { QuizPassageEditor } from '@/components/QuizPassageEditor';
import type { PassageDraft } from '@/components/QuizPassageEditor';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui/primitives';
import { NO_ANSWER } from '@/lib/importedExam';
import type { ImportedExam } from '@/lib/importedExam';
import { useLeaveGuard } from '@/lib/leaveGuard';
import {
  assignPassage,
  gatherPassages,
  groupByPassage,
  insertQuestion,
  MAX_PASSAGES,
  MAX_QUESTIONS,
  movePassage,
  moveQuestion,
  questionRange,
} from '@/lib/quizPassages';
import { languageTextProps } from '@/lib/utils';
import type { Language, ManageQuiz, QuizQuestionType, UpsertQuizInput } from '@/types/api';

/** Shared by saving and deleting. */
const changeKey = (lessonId: string) => ['change-quiz', lessonId];

const DEFAULT_PASS_PERCENT = 80;
const MAX_TIME_LIMIT = 300;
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
  /** `key` of its passage draft. */
  passageKey: number | null;
}

/** A card that jumps past others takes the control that moved it along, so the keyboard does not lose its place. */
const focusAfterMove = (control: HTMLElement) => requestAnimationFrame(() => control.focus());

function toDraft(q: UpsertQuizInput['questions'][number], key: number, passageKey: number | null = null): QuestionDraft {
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
    passageKey,
  };
}

function emptyDraft(key: number, passageKey: number | null = null): QuestionDraft {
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
    passageKey,
  };
}

/** A new question on its own in which nothing was typed yet. */
function isBlank(d: QuestionDraft): boolean {
  return !d.id && d.passageKey === null && ![d.prompt, d.audioText, ...d.options, d.typedAnswers, d.explanation, d.wordText].some((text) => text.trim());
}

const hasAnswer = (d: QuestionDraft) =>
  d.type === 'SingleChoice' ? d.correctOption >= 0 : d.typedAnswers.trim() !== '';

/** `passageKeys`: the passages in the order they are sent, or null for an API that does not know them. */
function toQuestions(drafts: QuestionDraft[], passageKeys: number[] | null): UpsertQuizInput['questions'] {
  return drafts.map((d) => {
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
      ...(passageKeys && { passageIndex: d.passageKey === null ? null : passageKeys.indexOf(d.passageKey) }),
    };
  });
}

function QuestionEditor({
  draft,
  number,
  passages,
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
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  language: Language | undefined;
  onChange: (changes: Partial<QuestionDraft>) => void;
  onAssign: (passageKey: number | null, select: HTMLElement) => void;
  onMove: (offset: 1 | -1, button: HTMLElement) => void;
  onDelete: () => void;
}) {
  const textProps = languageTextProps(language);

  return (
    <fieldset id={`question-${draft.key}`} tabIndex={-1} className="min-w-0 rounded-xl border border-line p-4 space-y-3">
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
            disabled={!canMoveUp}
            onClick={(e) => onMove(-1, e.currentTarget)}
          >
            <ArrowUp className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Đưa câu ${number} xuống`}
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
            aria-label={`Xóa câu ${number}`}
            disabled={!canDelete}
            onClick={onDelete}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {passages.length > 0 && (
        <label className="block space-y-1 text-xs font-semibold">
          <span>Thuộc bài đọc</span>
          <Select
            className="font-normal"
            value={draft.passageKey ?? ''}
            onChange={(e) => onAssign(e.target.value === '' ? null : Number(e.target.value), e.currentTarget)}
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
        <MarkPreview text={draft.prompt} />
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
            <Fragment key={index}>
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  required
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
              <MarkPreview text={option} />
            </Fragment>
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
  const [timeLimit, setTimeLimit] = useState(quiz?.timeLimitMinutes ?? null);
  // A new quiz: the API has not said anything yet, `isIncomplete` finds out after saving.
  const knowsPassages = !quiz || quiz.passages !== undefined;
  const [passages, setPassages] = useState<PassageDraft[]>(
    () => quiz?.passages?.map((p, key) => ({ key, id: p.id, title: p.title ?? '', content: p.content, source: p.source ?? '' })) ?? []
  );
  const [drafts, setDrafts] = useState(() => {
    const passageKeyOf = (id?: string | null) => passages.find((p) => p.id === id)?.key ?? null;
    return gatherPassages(quiz?.questions.map((q, key) => toDraft(q, key, passageKeyOf(q.passageId))) ?? [emptyDraft(0)]);
  });
  /** Changes when the quiz is saved without closing this form. */
  const [version, setVersion] = useState(quiz?.version ?? null);
  /** For questions and passages. */
  const nextKey = useRef(Math.max(drafts.length, passages.length));

  const [hasPendingImport, setHasPendingImport] = useState(false);
  const [isImportForgotten, setIsImportForgotten] = useState(false);
  /** After importing an exam. `issues` name their question by its draft key, so that they follow it around. */
  const [review, setReview] = useState<{ id: number; addedCount: number; issues: { key: number; reason: string }[] } | null>(null);

  const groups = groupByPassage(drafts, (d) => passages.find((p) => p.key === d.passageKey) ?? null);
  const usedPassages = groups.flatMap(({ passage }) => passage ?? []);
  const shownPassages = [...usedPassages, ...passages.filter((p) => !usedPassages.includes(p))];

  const save = useMutation({
    mutationKey: changeKey(lessonId),
    mutationFn: () =>
      apiClient.saveQuiz(lessonId, {
        version,
        passPercent,
        ...(knowsPassages && {
          timeLimitMinutes: timeLimit,
          passages: shownPassages.map((p) => ({ id: p.id, title: p.title || null, content: p.content, source: p.source || null })),
        }),
        questions: toQuestions(drafts, knowsPassages ? shownPassages.map((p) => p.key) : null),
      }),
    onSuccess: (saved) => {
      if (saved.passages !== undefined || (passages.length === 0 && timeLimit === null)) return onDone('Đã lưu quiz.');
      // An older API has left out the passages and the limit. Closing now would lose them.
      setVersion(saved.version);
      setDrafts((prev) => prev.map((d, index) => ({ ...d, id: saved.questions[index]?.id })));
    },
  });
  const isIncomplete = save.isSuccess;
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

  const importExam = (exam: ImportedExam) => {
    const passageKeys = exam.passages.map(() => nextKey.current++);
    const added = exam.questions.map((q) =>
      toDraft({ ...q, audioText: null, wordText: null }, nextKey.current++, q.passage === null ? null : passageKeys[q.passage])
    );
    setPassages((prev) => [
      ...prev,
      ...exam.passages.map(({ title, content, source }, index) => ({ key: passageKeys[index], title, content, source })),
    ]);
    update((prev) => [...prev.filter((d) => !isBlank(d)), ...added]);
    const issues = added.flatMap(({ key }, index) => exam.questions[index].issues.map((reason) => ({ key, reason })));
    setReview((prev) => ({ id: nextKey.current++, addedCount: added.length, issues: [...(prev?.issues ?? []), ...issues] }));
  };

  const reviewItems = drafts.flatMap((d, index) =>
    (review?.issues ?? []).flatMap(({ key, reason }) =>
      key !== d.key || (reason === NO_ANSWER && hasAnswer(d)) ? [] : [{ key, number: index + 1, reason }]
    )
  );

  const passageCard = (passage: PassageDraft, range: string | null) => (
    <QuizPassageEditor
      key={`passage-${passage.key}`}
      passage={passage}
      number={shownPassages.indexOf(passage) + 1}
      range={range}
      canMoveUp={movePassage(drafts, passage.key, -1) !== drafts}
      canMoveDown={movePassage(drafts, passage.key, 1) !== drafts}
      canAddQuestion={drafts.length < MAX_QUESTIONS}
      language={language}
      onChange={(changes) => {
        onDirty();
        setPassages((prev) => prev.map((p) => (p.key === passage.key ? { ...p, ...changes } : p)));
      }}
      onMove={(offset, button) => {
        update((prev) => movePassage(prev, passage.key, offset));
        focusAfterMove(button);
      }}
      onDelete={() => {
        const question = range
          ? `Xóa bài đọc này? Các câu hỏi của nó (${range}) vẫn được giữ.`
          : passage.content.trim() && 'Xóa bài đọc này?';
        if (question && !window.confirm(question)) return;
        update((prev) => prev.map((d) => (d.passageKey === passage.key ? { ...d, passageKey: null } : d)));
        setPassages((prev) => prev.filter((p) => p.key !== passage.key));
      }}
      onAddQuestion={() => {
        const key = nextKey.current++;
        update((prev) => insertQuestion(prev, emptyDraft(key, passage.key)));
      }}
    />
  );

  return (
    <div className="space-y-4">
      {/* Outside the form: Enter in these panels must not save the quiz. Closed, they are two buttons side by side. */}
      <div className="flex flex-wrap gap-3 [&>section]:w-full">
        <QuizGeneratorPanel
          lessonId={lessonId}
          existing={toQuestions(written, null)}
          room={MAX_QUESTIONS - written.length}
          onGenerate={(questions) => {
            const added = questions.map((q) => toDraft(q, nextKey.current++));
            update((prev) => [...prev.filter((d) => !isBlank(d)), ...added]);
          }}
        />
        <ExamImportPanel
          language={language}
          questionRoom={MAX_QUESTIONS - written.length}
          passageRoom={MAX_PASSAGES - passages.length}
          knowsPassages={knowsPassages}
          onPendingChange={setHasPendingImport}
          onImport={importExam}
        />
      </div>
      {review && (
        <ExamReview
          key={review.id}
          addedCount={review.addedCount}
          items={reviewItems}
          onOpen={(key) => {
            const card = document.getElementById(`question-${key}`);
            card?.focus({ preventScroll: true });
            card?.scrollIntoView({ block: 'start' });
          }}
          onDismiss={(reason) => setReview({ ...review, issues: review.issues.filter((issue) => issue.reason !== reason) })}
        />
      )}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setIsImportForgotten(hasPendingImport);
          if (hasPendingImport || isPending) return;
          remove.reset();
          save.mutate();
        }}
      >
        <div className="flex flex-wrap gap-x-6 gap-y-3">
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
          {knowsPassages && (
            <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>Giới hạn thời gian (phút)</span>
              <Input
                type="number"
                min={1}
                max={MAX_TIME_LIMIT}
                className="w-40"
                placeholder="Không giới hạn"
                value={timeLimit ?? ''}
                onChange={(e) => {
                  onDirty();
                  setTimeLimit(e.target.value === '' ? null : Number(e.target.value));
                }}
              />
            </label>
          )}
        </div>
        <p className="text-xs text-ink-muted">
          Trong {knowsPassages && 'bài đọc, '}câu hỏi, lựa chọn và giải thích: <code>[u]chữ[/u]</code> là gạch chân,{' '}
          <code>[b]chữ[/b]</code> là in đậm.
        </p>

        {groups.flatMap(({ passage, start, items }) => [
          passage && passageCard(passage, questionRange(start, items.length)),
          ...items.map((draft, index) => (
            <div
              key={`question-${draft.key}`}
              className={passage ? 'border-l-4 border-accent-text pl-3' : undefined}
            >
              <QuestionEditor
                draft={draft}
                number={start + index + 1}
                passages={shownPassages}
                canMoveUp={moveQuestion(drafts, draft.key, -1) !== drafts}
                canMoveDown={moveQuestion(drafts, draft.key, 1) !== drafts}
                canDelete={drafts.length > 1}
                language={language}
                onChange={(changes) =>
                  update((prev) => prev.map((d) => (d.key === draft.key ? { ...d, ...changes } : d)))
                }
                onAssign={(passageKey, select) => {
                  update((prev) => assignPassage(prev, draft.key, passageKey));
                  focusAfterMove(select);
                }}
                onMove={(offset, button) => {
                  update((prev) => moveQuestion(prev, draft.key, offset));
                  focusAfterMove(button);
                }}
                onDelete={() => update((prev) => prev.filter((d) => d.key !== draft.key))}
              />
            </div>
          )),
        ])}
        {shownPassages.slice(usedPassages.length).map((passage) => passageCard(passage, null))}

        <div className="flex flex-wrap gap-2">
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
          {knowsPassages && (
            <Button
              type="button"
              variant="outline"
              disabled={passages.length >= MAX_PASSAGES}
              onClick={() => {
                const key = nextKey.current++;
                onDirty();
                setPassages((prev) => [...prev, { key, title: '', content: '', source: '' }]);
              }}
            >
              <Plus className="w-4 h-4" /> Thêm bài đọc
            </Button>
          )}
        </div>

        {isImportForgotten && hasPendingImport && (
          <StatusText tone="danger" role="alert">
            Chưa lưu: khung "Nhập từ Word, Excel" còn file chưa đưa vào bản nháp. Hãy đưa các câu vào bản nháp, hoặc bấm "Bỏ
            file này".
          </StatusText>
        )}
        {isIncomplete && (
          <StatusText tone="danger" role="alert">
            Đã lưu câu hỏi, nhưng bài đọc và giới hạn thời gian chưa được lưu vì máy chủ còn chạy bản cũ. Hãy giữ cửa sổ
            này và bấm lưu lại sau ít phút.
          </StatusText>
        )}
        {error && (
          <StatusText tone="danger" role="alert">
            <ul className="space-y-1">
              {itemErrorMessages(error, 'Không lưu được quiz. Vui lòng thử lại.', { questions: 'Câu', passages: 'Bài đọc' }).map((message) => (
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
  const [isDirty, setIsDirty] = useState(false);
  const isSaving = useIsMutating({ mutationKey: changeKey(lesson.id) }) > 0;
  // Loaded once per opening: a background reload must not replace what is being typed.
  const quiz = useQuery({
    queryKey: ['manage-quiz', lesson.id],
    queryFn: () => apiClient.getManageQuiz(lesson.id),
    staleTime: Infinity,
    gcTime: 0,
  });
  useLeaveGuard(isDirty, () => 'Quiz chưa lưu, rời trang là mất phần vừa sửa. Vẫn rời đi?');

  return (
    <Modal
      open
      onClose={() => {
        if (!isDirty || window.confirm('Đóng mà không lưu quiz?')) onClose();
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
          onDirty={() => setIsDirty(true)}
          onDone={onDone}
        />
      )}
    </Modal>
  );
}
