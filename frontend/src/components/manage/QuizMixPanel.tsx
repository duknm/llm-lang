// LỊCH SỬ THAY ĐỔI
// 2027-01-01: chỉ báo ở ô gõ sai; lỗi nhận được focus; hai chương trùng tên
// 2027-01-01: tạo file, khung "Lấy câu từ khóa này" của trang soạn quiz

import { useId, useState } from 'react';
import { ChevronDown, ChevronRight, Shuffle } from 'lucide-react';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { useCourseQuizzes } from '@/lib/exercises';
import { availableCount, canMix, mixRowText } from '@/lib/quizMix';
import type { MixRow } from '@/lib/quizMix';
import { MAX_QUESTIONS } from '@/lib/quizPassages';
import type { CourseQuizSummary, QuizMixInput, QuizQuestionType } from '@/types/api';

const TYPES: { type: QuizQuestionType; label: string }[] = [
  { type: 'SingleChoice', label: 'Chọn đáp án' },
  { type: 'TypedAnswer', label: 'Gõ đáp án' },
  { type: 'NumberAnswer', label: 'Trả lời bằng số' },
];
const ALL_TYPES = TYPES.map(({ type }) => type);

/** What the author wants, without what only the editor knows. `names`: one for each of `picks`. */
export type MixWish = Pick<QuizMixInput, 'picks' | 'types' | 'prefersMissed' | 'isShuffled'> & {
  names: string[];
  chapterOf: (lessonId: string) => string | undefined;
};

/** 0 for an empty field, and NaN for what is no count. */
const readCount = (text: string | undefined) => {
  if (!text?.trim()) return 0;
  const count = Number(text);
  return Number.isInteger(count) && count >= 0 ? count : NaN;
};

function CountRow({ label, available, value, lockedSum, onChange }: {
  label: string;
  available: number;
  value: string;
  /** Chosen on the other level instead: shown, but not to be changed here. Null when nothing is, NaN when it is no count. */
  lockedSum: number | null;
  onChange: (value: string) => void;
}) {
  const noteId = useId();
  const count = readCount(value);
  const isWrong = lockedSum === null && Number.isNaN(count);
  const problem = isWrong ? 'Nhập số nguyên.' : lockedSum === null && count > available ? `Chỉ có ${available} câu.` : null;
  return (
    <div className="flex items-center gap-2">
      <div id={noteId} className="text-right text-xs text-ink-muted">
        <p className="whitespace-nowrap">{available} câu</p>
        {problem && <p className="font-medium text-warning">{problem}</p>}
      </div>
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_QUESTIONS}
        aria-label={`Số câu lấy từ ${label}`}
        aria-describedby={noteId}
        aria-invalid={isWrong || undefined}
        className="h-11 w-20 shrink-0 md:h-9"
        placeholder="0"
        disabled={lockedSum !== null || (available === 0 && !value)}
        value={lockedSum === null ? value : Number.isNaN(lockedSum) ? '' : lockedSum}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function ChapterRow({ title, quizzes, types, counts, onChange }: {
  title: string;
  quizzes: CourseQuizSummary[];
  types: QuizQuestionType[];
  /** By the id of a chapter or a lesson. */
  counts: Record<string, string>;
  onChange: (id: string, value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const listId = useId();
  const { chapterId } = quizzes[0];
  const ofLessons = quizzes.map(({ lessonId }) => readCount(counts[lessonId])).filter((count) => count !== 0);
  const ofChapter = readCount(counts[chapterId]);
  const Icon = isOpen ? ChevronDown : ChevronRight;
  return (
    <li className="py-1.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={listId}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded text-left text-sm font-medium text-ink md:min-h-9"
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
          <span className="min-w-0 break-words">{title}</span>
        </button>
        <CountRow
          label={title}
          available={availableCount(quizzes, types)}
          value={counts[chapterId] ?? ''}
          lockedSum={ofLessons.length > 0 ? ofLessons.reduce((a, b) => a + b, 0) : null}
          onChange={(value) => onChange(chapterId, value)}
        />
      </div>
      <ul id={listId} hidden={!isOpen} className="space-y-1.5 py-1 pl-5">
        {isOpen &&
          quizzes.map((quiz) => (
            <li key={quiz.lessonId} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words text-ink-soft">{quiz.title}</span>
              <CountRow
                label={quiz.title}
                available={availableCount([quiz], types)}
                value={counts[quiz.lessonId] ?? ''}
                lockedSum={ofChapter !== 0 ? 0 : null}
                onChange={(value) => onChange(quiz.lessonId, value)}
              />
            </li>
          ))}
      </ul>
    </li>
  );
}

/** Takes questions at random out of the other quizzes of the course. The editor puts them into the draft. */
export function QuizMixPanel({
  courseId,
  exceptLessonId,
  isOpenAtFirst,
  writtenCount,
  passageRoom,
  isTaking,
  error,
  result,
  undoCount,
  onTake,
  onUndo,
}: {
  courseId: string;
  /** The lesson whose quiz is being edited. */
  exceptLessonId: string | undefined;
  isOpenAtFirst: boolean;
  /** Questions in the draft. */
  writtenCount: number;
  /** How many more passages fit. */
  passageRoom: number;
  isTaking: boolean;
  error: string | null;
  /** Of the last take; null when there was none. */
  result: MixRow[] | null;
  /** How many questions "Bỏ lượt vừa lấy" takes out. */
  undoCount: number;
  onTake: (wish: MixWish) => void;
  onUndo: () => void;
}) {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [types, setTypes] = useState(ALL_TYPES);
  const [prefersMissed, setPrefersMissed] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const query = useCourseQuizzes(courseId);
  const all = shownData(query)?.quizzes;
  const isPossible = canMix(all, exceptLessonId);

  // Nothing to take from, or an API that cannot do it. Once open it stays, to say so.
  if (!isOpen && !isPossible) return null;
  if (!isOpen) {
    return (
      <Button type="button" variant="outline" onClick={() => setIsOpen(true)}>
        <Shuffle aria-hidden="true" className="h-4 w-4" /> Lấy câu từ khóa này
      </Button>
    );
  }

  const quizzes = (all ?? []).filter(({ lessonId, questionGroups }) => lessonId !== exceptLessonId && questionGroups?.length);
  const chapters = [...new Set(quizzes.map(({ chapterId }) => chapterId))].map((id) => quizzes.filter((quiz) => quiz.chapterId === id));
  // By the quizzes: what was typed for one that is gone by now no longer counts.
  const wanted = chapters
    .flatMap((ofChapter) => [
      { name: ofChapter[0].chapterTitle, chapterId: ofChapter[0].chapterId, available: availableCount(ofChapter, types) },
      ...ofChapter.map((quiz) => ({
        name: `${quiz.chapterTitle}, ${quiz.title}`, lessonId: quiz.lessonId, available: availableCount([quiz], types),
      })),
    ])
    .map((item) => ({ ...item, count: readCount(counts['chapterId' in item ? item.chapterId : item.lessonId]) }))
    .filter(({ count }) => count !== 0);
  const total = wanted.reduce((sum, { count }) => sum + count, 0);
  const isValid = !Number.isNaN(total);
  const excess = writtenCount + total - MAX_QUESTIONS;
  /** At most: `total` can be more than there is. */
  const expected = wanted.reduce((sum, { count, available }) => sum + Math.min(count, available), 0);
  const hasPassages = quizzes.some(({ questionGroups }) => questionGroups!.some(({ isPassage }) => isPassage));

  return (
    <section aria-label="Lấy câu từ khóa này" className="space-y-3 rounded-xl border border-line p-4">
      <h3 className="text-sm font-semibold">Lấy câu từ khóa này</h3>
      {!all ? (
        <QueryStatus query={query} loading="Đang tải các quiz của khóa..." fallback="Không tải được các quiz của khóa." />
      ) : !isPossible ? (
        <p className="text-sm text-ink-soft">
          {all.length > 0 && all.every(({ questionGroups }) => !questionGroups)
            ? 'Máy chủ còn chạy bản cũ nên chưa ghép đề được. Hãy thử lại sau ít phút.'
            : 'Khóa chưa có câu nào để lấy. Câu được lấy từ quiz của các bài trong chương.'}
        </p>
      ) : (
        <form
          noValidate
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!isValid || total === 0 || excess > 0 || types.length === 0) return;
            onTake({
              picks: wanted.map((item) => ({
                ...('chapterId' in item ? { chapterId: item.chapterId } : { lessonId: item.lessonId }),
                count: item.count,
              })),
              names: wanted.map(({ name }) => name),
              types: types.length === ALL_TYPES.length ? null : types,
              prefersMissed,
              isShuffled,
              chapterOf: (id) => quizzes.find(({ lessonId }) => lessonId === id)?.chapterId,
            });
          }}
        >
          <p className="text-sm text-ink-soft">
            Gõ số câu cần lấy ở chương, hoặc mở chương ra để gõ ở từng bài. Câu được chép vào cuối bản nháp, sửa thoải mái mà
            không đổi quiz gốc.
          </p>
          <fieldset>
            <legend className="text-xs font-semibold">Loại câu</legend>
            <div className="flex flex-wrap gap-x-5">
              {TYPES.map(({ type, label }) => (
                <label key={type} className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={types.includes(type)}
                    onChange={(e) =>
                      setTypes((prev) => ALL_TYPES.filter((known) => (known === type ? e.target.checked : prev.includes(known))))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            {hasPassages && types.length > 0 && types.length < ALL_TYPES.length && (
              <p className="text-xs text-ink-muted">Bài đọc chỉ được lấy khi mọi câu của nó đúng loại đã chọn.</p>
            )}
          </fieldset>
          <ul aria-label="Các chương có câu để lấy" className="divide-y divide-line border-y border-line">
            {chapters.map((ofChapter) => (
              <ChapterRow
                key={ofChapter[0].chapterId}
                title={ofChapter[0].chapterTitle}
                quizzes={ofChapter}
                types={types}
                counts={counts}
                onChange={(id, value) => setCounts((prev) => ({ ...prev, [id]: value }))}
              />
            ))}
          </ul>
          <div className="flex flex-wrap gap-x-5">
            {[
              { label: 'Ưu tiên câu lớp hay sai', checked: prefersMissed, set: setPrefersMissed },
              { label: 'Trộn thứ tự câu', checked: isShuffled, set: setIsShuffled },
            ].map(({ label, checked, set }) => (
              <label key={label} className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
                <input type="checkbox" className="h-4 w-4" checked={checked} onChange={(e) => set(e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
          <div role="status" className="space-y-1 text-sm">
            {types.length === 0 ? (
              <StatusText tone="warning">Hãy chọn ít nhất một loại câu.</StatusText>
            ) : !isValid ? (
              <StatusText tone="warning">Có ô số câu chưa đúng, hãy nhập số nguyên.</StatusText>
            ) : excess > 0 && total > 0 ? (
              <StatusText tone="danger">
                Đề tối đa {MAX_QUESTIONS} câu, đang có {writtenCount} câu: xin {total} câu là thừa {excess} câu.
              </StatusText>
            ) : (
              total > 0 && (
                <p className="font-medium text-ink">
                  Lấy {expected < total && 'tối đa '}
                  {expected} câu, đề sẽ có {expected < total && 'tối đa '}
                  {writtenCount + expected} câu.
                </p>
              )
            )}
            {hasPassages && (
              <p className="text-ink-muted">
                {passageRoom > 0 ? `Đề còn chỗ cho ${passageRoom} bài đọc.` : 'Đề đã đủ bài đọc nên chỉ lấy câu lẻ.'}
              </p>
            )}
          </div>
          <Button
            type="submit"
            data-field="mix-take"
            className="h-11 md:h-9"
            disabled={!isValid || total === 0 || excess > 0 || types.length === 0}
          >
            <Shuffle aria-hidden="true" className="h-4 w-4" /> {isTaking ? 'Đang lấy câu...' : 'Lấy ngẫu nhiên'}
          </Button>
        </form>
      )}
      {error && (
        <StatusText tone="danger" role="alert" data-field="mix-notice" tabIndex={-1}>
          {error}
        </StatusText>
      )}
      {(result || undoCount > 0) && (
        <div data-field="mix-result" tabIndex={-1} className="space-y-2 rounded-lg bg-raised p-3 text-sm">
          {result && (
            <>
              <StatusText tone={result.some(({ takenCount }) => takenCount > 0) ? 'success' : 'warning'}>
                {result.some(({ takenCount }) => takenCount > 0)
                  ? `Đã thêm ${result.reduce((sum, { takenCount }) => sum + takenCount, 0)} câu vào cuối bản nháp. Mở từng câu để xem, câu nào chưa ưng thì bấm "Đổi câu khác".`
                  : 'Không lấy được câu nào.'}
              </StatusText>
              <ul className="space-y-1">
                {/* Two chapters can have the same name. */}
                {result.map((row, index) => (
                  <li key={index} className="break-words">{mixRowText(row)}</li>
                ))}
              </ul>
            </>
          )}
          {undoCount > 0 && (
            <Button type="button" variant="outline" className="h-11 md:h-9" onClick={onUndo}>
              Bỏ lượt vừa lấy ({undoCount} câu)
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
