// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, cửa sổ xem từng câu và các phần quanh nó (tách từ AttemptQuestions) để trang kết quả của lớp dùng chung

import { Fragment, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { QuizPassageText } from '@/components/QuizPassageText';
import { AudioPrompt } from '@/components/QuizQuestionField';
import { StatusText } from '@/components/StatusText';
import { Button, Modal } from '@/components/ui/primitives';
import { groupByPassage } from '@/lib/quizPassages';
import { useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, QuizPassage } from '@/types/api';

type Voice = SpeechSynthesisVoice | null | undefined;

/** What the window needs to know about a question. What is missing was not sent, and is not shown. */
export interface ShownQuestion {
  /** Unique in the list. */
  id: string;
  prompt: string;
  /** The same object for all its questions. */
  passage?: (QuizPassage & { isEdited?: boolean }) | null;
  explanation?: string | null;
  audioText?: string | null;
  wordText?: string | null;
}

/** Of the list as given, so the numbers stay the same under every filter. */
export interface Numbered<T> {
  question: T;
  number: number;
}

export const numbered = <T,>(questions: T[]) => questions.map((question, index): Numbered<T> => ({ question, number: index + 1 }));

/** Neighbours about the same passage, with a title when the quiz has passages at all. */
export function titledGroups<T extends ShownQuestion>(items: Numbered<T>[], passages: QuizPassage[]) {
  return groupByPassage(items, ({ question }) => question.passage ?? null).map(({ passage, items }) => ({
    passage,
    items,
    title: passage ? `Bài đọc ${passages.indexOf(passage) + 1}` : passages.length > 0 ? 'Câu không thuộc bài đọc' : null,
  }));
}

export const passagesOf = (questions: ShownQuestion[]) => [...new Set(questions.flatMap(({ passage }) => passage ?? []))];

/** The cells of one passage under their title. */
export function QuestionSection({ title, passage, note, heading: Heading = 'h2', language, children }: {
  title: string | null;
  passage: QuizPassage | null;
  /** After the title. */
  note?: string;
  heading?: 'h2' | 'h3';
  language: Language | null;
  children: ReactNode;
}) {
  return (
    <section aria-label={title ?? 'Các câu'} className="space-y-3">
      {title && (
        <Heading className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold text-ink">
          <span className="min-w-0 break-words">
            {title}
            {passage?.title && (
              <>
                : <span {...languageTextProps(language)}><MarkedText text={passage.title} /></span>
              </>
            )}
          </span>{' '}
          {note && <span className="font-normal tabular-nums text-ink-muted">{note}</span>}
        </Heading>
      )}
      {children}
    </section>
  );
}

export function Answers({ texts, hasMarks, language }: {
  texts: string[];
  /** False for a typed answer: its characters are shown as they are. */
  hasMarks: boolean;
  language: Language | null;
}) {
  return (
    <strong {...languageTextProps(language)}>
      {texts.map((text, index) => (
        <Fragment key={index}>
          {index > 0 && ' / '}
          {hasMarks ? <MarkedText text={text} /> : text}
        </Fragment>
      ))}
    </strong>
  );
}

/** The question itself, and `children` between it and its explanation. */
export function QuestionText({ question, language, voice, children }: {
  question: ShownQuestion;
  language: Language | null;
  voice: Voice;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <p {...languageTextProps(language)} className="text-lg font-medium text-ink whitespace-pre-line break-words">
        <MarkedText text={question.prompt} />
      </p>
      {question.audioText && (
        <div data-keeps-arrows>
          <AudioPrompt text={question.audioText} language={language} voice={voice} />
        </div>
      )}
      {/* Generated listening questions all have the same prompt: only the word tells them apart. */}
      {question.wordText && (
        <p className="break-words text-sm text-ink-soft">
          Từ được hỏi:{' '}
          <strong {...languageTextProps(language)} className="text-base text-accent-text">
            {question.wordText}
          </strong>
        </p>
      )}
      {children}
      {question.explanation && (
        <p className="text-sm text-ink-soft whitespace-pre-line break-words">
          <strong>Giải thích:</strong> <MarkedText text={question.explanation} />
        </p>
      )}
    </div>
  );
}

/**
 * Which question is open. Closing gives the focus to its cell, `data-question` inside `rootRef`, or back to a button
 * elsewhere that opened it, as long as nothing else has been looked at.
 */
export function useOpenQuestion() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  /** Still known while the window closes. Null for a question that was not opened by its cell. */
  const lastId = useRef<string | null>(null);
  return {
    rootRef,
    openId,
    open: (id: string, isFromElsewhere = false) => {
      lastId.current = isFromElsewhere ? null : id;
      setOpenId(id);
    },
    close: () => setOpenId(null),
    getReturnFocus: () =>
      [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-question]') ?? [])].find(
        (cell) => cell.dataset.question === lastId.current
      ),
  };
}

/** One question at a time. Back and forward go through `items`. */
export function QuestionWindow<T extends ShownQuestion>({ items, openQuestion, filterLabel, language, renderVerdict, renderBody }: {
  items: Numbered<T>[];
  openQuestion: ReturnType<typeof useOpenQuestion>;
  /** Of the filter, or null when all questions are shown. */
  filterLabel?: string | null;
  language: Language | null;
  /** Next to the title. */
  renderVerdict: (question: T) => ReactNode;
  renderBody: (question: T, voice: Voice) => ReactNode;
}) {
  const index = items.findIndex(({ question }) => question.id === openQuestion.openId);
  if (index < 0) return null;
  return (
    <OpenWindow
      items={items}
      index={index}
      filterLabel={filterLabel}
      language={language}
      renderVerdict={renderVerdict}
      renderBody={renderBody}
      onStep={(offset) => {
        const next = items[index + offset];
        if (next) openQuestion.open(next.question.id);
      }}
      onClose={openQuestion.close}
      getReturnFocus={openQuestion.getReturnFocus}
    />
  );
}

function OpenWindow<T extends ShownQuestion>({
  items, index, filterLabel, language, renderVerdict, renderBody, onStep, onClose, getReturnFocus,
}: {
  items: Numbered<T>[];
  index: number;
  filterLabel?: string | null;
  language: Language | null;
  renderVerdict: (question: T) => ReactNode;
  renderBody: (question: T, voice: Voice) => ReactNode;
  onStep: (offset: 1 | -1) => void;
  onClose: () => void;
  getReturnFocus: () => HTMLElement | undefined;
}) {
  const voice = useVoice(language?.ttsLocale);
  const { question, number } = items[index];
  const { passage } = question;
  // One width for all of them, or the buttons would move from one question to the next.
  const isWide = items.some((item) => item.question.passage);
  const canGoBack = index > 0;
  const canGoOn = index < items.length - 1;
  const scrollRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLElement>(null);

  // Below `lg` everything scrolls as one, and starts at the question.
  useEffect(() => {
    scrollRef.current?.scrollTo?.(0, 0);
    // The pane of the question before had it.
    if (document.activeElement === document.body) questionRef.current?.focus({ preventScroll: true });
  }, [question.id]);

  useEffect(() => {
    const step = (event: KeyboardEvent) => {
      const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key] as 1 | -1 | undefined;
      if (!offset || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if ((event.target as Element).closest?.('input, textarea, select, [data-keeps-arrows]')) return;
      event.preventDefault();
      onStep(offset);
    };
    document.addEventListener('keydown', step);
    return () => document.removeEventListener('keydown', step);
  }, [onStep]);

  const pane = 'min-w-0 px-4 py-5 focus-visible:-outline-offset-2 sm:px-6 lg:min-h-0 lg:overflow-y-auto';
  return (
    <Modal
      open
      hasPanes
      fitsContent={!passage}
      onClose={onClose}
      getReturnFocus={getReturnFocus}
      title={`Câu ${number}`}
      maxWidth={isWide ? 'lg:max-w-[85rem]' : 'lg:max-w-[53.75rem]'}
      actions={
        <>
          <p role="status" className="mr-auto flex items-center gap-x-3 text-sm text-ink-muted">
            {/* The title changes too, but only this is read out. */}
            <span className="sr-only">Câu {number}</span>{' '}
            {renderVerdict(question)}{' '}
            <span className="tabular-nums">
              {index + 1}/{items.length}
              {filterLabel && ` câu ${filterLabel.toLowerCase()}`}
            </span>
          </p>
          {/* Not `disabled`: at the last question the keyboard would lose its place. */}
          <div className="order-last flex w-full gap-2 sm:order-none sm:w-auto">
            <Button
              variant="outline"
              aria-disabled={!canGoBack}
              className="h-11 flex-1 px-3 aria-disabled:opacity-50 lg:h-9"
              onClick={() => onStep(-1)}
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Trước
            </Button>
            <Button
              variant="outline"
              aria-disabled={!canGoOn}
              className="h-11 flex-1 px-3 aria-disabled:opacity-50 lg:h-9"
              onClick={() => onStep(1)}
            >
              Sau <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </>
      }
    >
      <div
        ref={scrollRef}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden',
          passage && 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]'
        )}
      >
        {/* The key: another question starts at its top, and its voice stops. Tab stops, so that the arrow keys scroll. */}
        <section ref={questionRef} key={question.id} aria-label="Câu hỏi" tabIndex={0} className={pane}>
          <div className={cn(!passage && 'mx-auto max-w-[50.75rem]')}>
            {renderBody(question, voice)}
          </div>
        </section>
        {/* The key: the next question about the same passage leaves the reader where they were. */}
        {passage && (
          <section
            key={`passage-${passage.id}`}
            aria-label="Bài đọc"
            tabIndex={0}
            className={cn(pane, 'border-t border-line lg:order-first lg:border-r lg:border-t-0')}
          >
            {passage.isEdited && (
              <StatusText tone="warning" className="mb-3">
                Bài đọc này đã thay đổi sau lần làm, nội dung lúc đó có thể khác.
              </StatusText>
            )}
            <QuizPassageText passage={passage} language={language} />
          </section>
        )}
      </div>
    </Modal>
  );
}
