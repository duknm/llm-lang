// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hình hiện là [hình: mô tả]
// 2026-12-29: tạo file, danh sách câu và bài đọc bên trái trang soạn quiz

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert, Plus, Settings2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { namePictures } from '@/lib/pictures';
import { MAX_PASSAGES, MAX_QUESTIONS } from '@/lib/quizPassages';
import { orderedPassages, quizGroups } from '@/lib/quizForm';
import type { PassageDraft, QuizForm, QuizItem } from '@/lib/quizForm';
import { scrollIntoPane } from '@/lib/scrollPane';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language } from '@/types/api';

const FLAGS = {
  problem: { Icon: CircleAlert, text: 'Cần sửa', className: 'text-danger' },
  review: { Icon: TriangleAlert, text: 'Xem lại', className: 'text-warning' },
};

/** The start of a text without its marks: only to tell the rows apart. */
const snippet = (text: string) => namePictures(text).replace(/\[\/?[ub]\]/g, '').slice(0, 80);

export type ItemFlag = keyof typeof FLAGS;

/** Everything in the quiz from top to bottom, to choose what is edited next to it. */
export function QuizQuestionList({
  form,
  selected,
  flagOf,
  knowsPassages,
  isLocked,
  language,
  onSelect,
  onAddQuestion,
  onAddPassage,
}: {
  form: QuizForm;
  selected: QuizItem;
  flagOf: (item: QuizItem) => ItemFlag | null;
  /** False for an older API, which would lose passages. */
  knowsPassages: boolean;
  /** Nothing can be added while the quiz is being saved. */
  isLocked: boolean;
  language: Language | undefined;
  onSelect: (item: QuizItem) => void;
  onAddQuestion: () => void;
  onAddPassage: () => void;
}) {
  const topRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  // Also after a move: the row is somewhere else then.
  const position = form.questions.findIndex((d) => d.key === selected);
  useEffect(() => {
    const row = listRef.current?.querySelector('[aria-current]');
    if (row) scrollIntoPane(row, topRef.current!);
  }, [selected, position, form.questions.length, form.passages.length]);

  const passages = orderedPassages(form);
  const groups = quizGroups(form);
  const used = groups.map(({ passage }) => passage);

  const row = (item: QuizItem, name: ReactNode, text?: string, className?: string) => {
    const flag = flagOf(item);
    const look = flag && FLAGS[flag];
    const isOpen = item === selected;
    return (
      <button
        type="button"
        aria-current={isOpen || undefined}
        onClick={() => onSelect(item)}
        className={cn(
          // The margin keeps a focused row clear of the buttons that stay above.
          'flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm focus-visible:-outline-offset-2 md:min-h-9 md:scroll-mt-16',
          isOpen ? 'bg-accent-soft font-semibold text-accent-text' : 'text-ink hover:bg-raised',
          className
        )}
      >
        <span className="shrink-0">{name}</span>
        {text?.trim() && (
          <>
            {' '}
            <span
              {...languageTextProps(language)}
              className={cn('min-w-0 flex-1 truncate font-normal', isOpen ? 'text-accent-text' : 'text-ink-muted')}
            >
              {snippet(text)}
            </span>
          </>
        )}
        {look && (
          <>
            {' '}
            <span className={cn('ml-auto flex shrink-0 items-center gap-1 text-xs font-semibold', look.className)}>
              <look.Icon aria-hidden="true" className="h-3.5 w-3.5" /> {look.text}
            </span>
          </>
        )}
      </button>
    );
  };
  const passageRow = (passage: PassageDraft) =>
    row(passage.key, `Bài đọc ${passages.indexOf(passage) + 1}`, passage.title || passage.content, 'font-semibold');

  return (
    <div>
      <div ref={topRef} className="grid grid-cols-2 gap-2 border-b border-line bg-surface p-3 md:sticky md:top-0 md:z-10">
        <Button
          variant="outline"
          aria-label="Thêm câu hỏi"
          className="h-11 px-2 md:h-9"
          disabled={isLocked || form.questions.length >= MAX_QUESTIONS}
          onClick={onAddQuestion}
        >
          <Plus aria-hidden="true" className="h-4 w-4 shrink-0" /> Câu
        </Button>
        {knowsPassages && (
          <Button
            variant="outline"
            aria-label="Thêm bài đọc"
            className="h-11 px-2 md:h-9"
            disabled={isLocked || form.passages.length >= MAX_PASSAGES}
            onClick={onAddPassage}
          >
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0" /> Bài đọc
          </Button>
        )}
      </div>
      <nav ref={listRef} aria-label="Các câu trong quiz" className="space-y-0.5 p-2">
        {row(
          'settings',
          <span className="flex items-center gap-2">
            <Settings2 aria-hidden="true" className="h-4 w-4" /> Thông tin chung
          </span>
        )}
        <ul className="space-y-0.5">
          {groups.map(({ passage, start, items }) => {
            const questions = items.map((d, index) => (
              <li key={d.key}>{row(d.key, `Câu ${start + index + 1}`, d.prompt, passage ? 'pl-4' : undefined)}</li>
            ));
            return passage ? (
              <li key={`passage-${passage.key}`} className="pt-1">
                {passageRow(passage)}
                <ul className="ml-2.5 space-y-0.5 border-l-2 border-line-strong">{questions}</ul>
              </li>
            ) : (
              questions
            );
          })}
          {passages
            .filter((passage) => !used.includes(passage))
            .map((passage) => (
              <li key={`passage-${passage.key}`} className="pt-1">
                {passageRow(passage)}
              </li>
            ))}
        </ul>
      </nav>
    </div>
  );
}
