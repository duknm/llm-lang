// LỊCH SỬ THAY ĐỔI
// 2026-12-29: câu có lựa chọn: báo câu đã sửa sau lần làm, giữ câu trả lời không còn trong các lựa chọn, ghi "(bỏ trống)"; báo bài đọc đã sửa; câu đã đổi đề không tách đôi nhóm của bài đọc
// 2026-12-29: lựa chọn đã chọn chỉ tô đỏ khi biết câu đó sai; câu bỏ trống không có lựa chọn nào được ghi là đã chọn
// 2026-12-29: cửa sổ của câu không có bài đọc cao vừa nội dung; Trước / Sau đứng yên khi chuyển câu
// 2026-12-29: tạo file, xem từng câu của một lần làm: bộ lọc, lưới số câu, cửa sổ một câu; dùng chung cho người học và người dạy (thay danh sách thẻ của AttemptReview, AttemptDetail)

import { Fragment, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, MinusCircle, XCircle } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { QuestionGrid, QuestionLegend } from '@/components/QuestionGrid';
import { QuizPassageText } from '@/components/QuizPassageText';
import { AudioPrompt, optionLetter } from '@/components/QuizQuestionField';
import { StatusText } from '@/components/StatusText';
import { Button, Modal } from '@/components/ui/primitives';
import { groupByPassage } from '@/lib/quizPassages';
import { useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, QuestionState, QuizPassage } from '@/types/api';

export type AttemptState = 'correct' | 'wrong' | 'skipped';

/** One question of an attempt. What is missing was not sent, and is not shown. */
export interface AttemptQuestion {
  /** Unique in the attempt. */
  id: string;
  /** Null when the API sent no result for it. */
  state: AttemptState | null;
  prompt: string;
  givenAnswer: string;
  /** Null when they are not known. */
  correctAnswers: string[] | null;
  /** What happened to the question since then. */
  change?: QuestionState;
  /** Empty when the answer is typed. */
  options?: string[];
  /** The same object for all its questions. */
  passage?: (QuizPassage & { isEdited?: boolean }) | null;
  explanation?: string | null;
  audioText?: string | null;
  wordText?: string | null;
}

const VERDICTS = {
  correct: { text: 'Đúng', Icon: CheckCircle2, className: 'text-success' },
  wrong: { text: 'Sai', Icon: XCircle, className: 'text-danger' },
  skipped: { text: 'Bỏ trống', Icon: MinusCircle, className: 'text-ink-soft' },
};

type Filter = 'all' | AttemptState;
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'wrong', label: 'Sai' },
  { value: 'skipped', label: 'Bỏ trống' },
  { value: 'correct', label: 'Đúng' },
];

function Answers({ texts, hasMarks, language }: {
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

function OptionLine({ letter, option, isRight, isChosen, isWrong, isEdited, isOwn, language }: {
  letter: string;
  option: string;
  /** With the answers of today. */
  isRight: boolean;
  isChosen: boolean;
  /** Chosen, and known to be wrong. */
  isWrong: boolean;
  isEdited: boolean;
  isOwn: boolean;
  language: Language | null;
}) {
  const chosen = isOwn ? 'Bạn chọn' : 'Đã chọn';
  // An edited question may have been graded with other answers, so its options never say how the chosen one was graded.
  const right = isEdited ? 'Đáp án hiện tại' : isChosen ? 'đúng' : 'Đáp án đúng';
  const note = [isChosen && chosen, isRight && right].filter(Boolean).join(isEdited ? ' · ' : ', ');
  const Icon = isRight ? CheckCircle2 : isWrong ? XCircle : null;
  return (
    <li
      className={cn(
        'flex flex-wrap items-baseline gap-x-2 rounded-lg px-3 py-2 text-ink-soft',
        isRight ? 'bg-success-soft text-success' : isWrong ? 'bg-danger-soft text-danger' : isChosen && 'bg-raised text-ink'
      )}
    >
      <span className="font-semibold">{letter}.</span>{' '}
      <span {...languageTextProps(language)} className="min-w-0 flex-1 break-words">
        <MarkedText text={option} />
      </span>{' '}
      {note && (
        <span className="flex items-center gap-1 text-xs font-semibold">
          {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />} {note}
        </span>
      )}
    </li>
  );
}

/** Of a question that may have changed since: the answers shown are always those of today. */
function CorrectAnswers({ question, hasMarks, language }: { question: AttemptQuestion; hasMarks: boolean; language: Language | null }) {
  if (question.change === 'Deleted') {
    return <p className="text-ink-muted">Câu này đã bị xóa sau lần làm, nên không còn đáp án.</p>;
  }
  if (question.change === 'PromptChanged') {
    return <p className="text-ink-muted">Đề của câu này đã được sửa sau lần làm, nên không hiện đáp án.</p>;
  }
  if (!question.correctAnswers) return null;
  return (
    <p className="break-words text-ink-soft">
      {question.change === 'Edited' ? 'Đáp án hiện tại' : 'Đáp án đúng'}:{' '}
      <Answers texts={question.correctAnswers} hasMarks={hasMarks} language={language} />
    </p>
  );
}

function QuestionBody({ question, isOwn, language, voice }: {
  question: AttemptQuestion;
  isOwn: boolean;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
}) {
  const { options, givenAnswer, correctAnswers, state } = question;
  // Without options in the data it may still have been one to choose, whose options can have marks.
  const hasMarks = !options || options.length > 0;
  const isEdited = question.change === 'Edited';
  const isBlank = !givenAnswer.trim();
  const given = (
    <p className="break-words text-sm text-ink-soft">
      {isOwn ? 'Bạn trả lời' : 'Đã trả lời'}:{' '}
      {isBlank ? <em>(bỏ trống)</em> : <Answers texts={[givenAnswer]} hasMarks={hasMarks} language={language} />}
    </p>
  );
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

      {options && options.length > 0 ? (
        <div className="space-y-2">
          {/* Blank, or an option that has been edited or removed since. */}
          {(isBlank || !options.includes(givenAnswer)) && given}
          <ul className="space-y-1">
            {options.map((option, index) => {
              const isChosen = !isBlank && option === givenAnswer;
              const isRight = Boolean(correctAnswers?.includes(option));
              return (
                <OptionLine
                  key={index}
                  letter={optionLetter(index)}
                  option={option}
                  isRight={isRight}
                  isChosen={isChosen}
                  isWrong={isChosen && !isRight && state === 'wrong'}
                  isEdited={isEdited}
                  isOwn={isOwn}
                  language={language}
                />
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="space-y-2 text-sm text-ink-soft">
          {given}
          {/* A learner who was right has just read it above. A teacher also wants to see what else counts. */}
          {!(isOwn && state === 'correct') && <CorrectAnswers question={question} hasMarks={hasMarks} language={language} />}
        </div>
      )}
      {isEdited && <StatusText tone="warning">Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.</StatusText>}
      {question.explanation && (
        <p className="text-sm text-ink-soft whitespace-pre-line break-words">
          <strong>Giải thích:</strong> <MarkedText text={question.explanation} />
        </p>
      )}
    </div>
  );
}

/** Of the list as given, so the numbers stay the same under every filter. */
interface Numbered {
  question: AttemptQuestion;
  number: number;
}

/** One question at a time. Back and forward go through `items`. */
function QuestionWindow({ items, index, filterLabel, isOwn, language, onStep, onClose, getReturnFocus }: {
  items: Numbered[];
  index: number;
  /** Of the filter, or null when all questions are shown. */
  filterLabel: string | null;
  isOwn: boolean;
  language: Language | null;
  onStep: (offset: 1 | -1) => void;
  onClose: () => void;
  getReturnFocus: () => HTMLElement | undefined;
}) {
  const voice = useVoice(language?.ttsLocale);
  const { question, number } = items[index];
  const { passage } = question;
  // One width for all of them, or the buttons would move from one question to the next.
  const isWide = items.some((item) => item.question.passage);
  const verdict = question.state && VERDICTS[question.state];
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
            {verdict && (
              <span className={cn('flex items-center gap-1.5 font-semibold', verdict.className)}>
                <verdict.Icon aria-hidden="true" className="h-4 w-4" /> {verdict.text}
              </span>
            )}{' '}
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
            <QuestionBody question={question} isOwn={isOwn} language={language} voice={voice} />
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

/** Every question of a graded attempt, as numbers to open one by one. Only shows what it is given. */
export function AttemptQuestions({ questions, language, isOwn }: {
  /** In the order of the quiz, deleted ones last. */
  questions: AttemptQuestion[];
  language: Language | null;
  /** The learner looks at their own attempt. */
  isOwn: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Still known while the window closes. */
  const lastId = useRef<string | null>(null);

  const items = questions.map((question, index): Numbered => ({ question, number: index + 1 }));
  const matches = ({ question }: Numbered) => filter === 'all' || question.state === filter;
  const shown = items.filter(matches);
  const openIndex = shown.findIndex(({ question }) => question.id === openId);
  const open = (id: string) => {
    lastId.current = id;
    setOpenId(id);
  };

  const passages = [...new Set(questions.flatMap(({ passage }) => passage ?? []))];
  const isDeleted = ({ question }: Numbered) => question.change === 'Deleted';
  // It may belong to a passage, but the API does not say to which: left in its place, it would split that one in two.
  const isUnplaced = ({ question }: Numbered) => passages.length > 0 && question.change === 'PromptChanged';
  const groups = [
    ...groupByPassage(items.filter((item) => !isDeleted(item) && !isUnplaced(item)), ({ question }) => question.passage ?? null)
      .map(({ passage, items }) => ({
        passage,
        items,
        title: passage ? `Bài đọc ${passages.indexOf(passage) + 1}` : passages.length > 0 ? 'Câu không thuộc bài đọc' : null,
      })),
    { passage: null, items: items.filter(isUnplaced), title: 'Câu đã sửa đề sau lần làm' },
    { passage: null, items: items.filter(isDeleted), title: 'Câu đã xóa khỏi quiz' },
  ].filter((group) => group.items.some(matches));

  return (
    <div ref={rootRef} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="group" aria-label="Lọc câu" className="flex flex-wrap gap-2">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm font-medium lg:min-h-9',
                filter === value ? 'border-ink bg-ink text-page' : 'border-line-strong text-ink-soft hover:bg-raised'
              )}
            >
              {label} ({value === 'all' ? items.length : questions.filter(({ state }) => state === value).length})
            </button>
          ))}
        </div>
        <QuestionLegend isDuringAttempt={false} />
      </div>

      {groups.length === 0 && (
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Không có câu nào.
        </p>
      )}
      {groups.map((group) => {
        const { title } = group;
        const cells = group.items.filter(matches);
        return (
          <section key={group.items[0].question.id} aria-label={title ?? 'Các câu'} className="space-y-3">
            {title && (
              <h2 className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold text-ink">
                <span className="min-w-0 break-words">
                  {title}
                  {group.passage?.title && (
                    <>
                      : <span {...languageTextProps(language)}><MarkedText text={group.passage.title} /></span>
                    </>
                  )}
                </span>{' '}
                {/* Of the whole group, whatever the filter hides. */}
                <span className="font-normal tabular-nums text-ink-muted">
                  {group.items.filter(({ question }) => question.state === 'correct').length}/{group.items.length} đúng
                </span>
              </h2>
            )}
            <QuestionGrid
              hasLegend={false}
              cells={cells.map(({ question, number }) => ({ id: question.id, number, state: question.state }))}
              onPick={(index) => open(cells[index].question.id)}
            />
          </section>
        );
      })}

      {openIndex >= 0 && (
        <QuestionWindow
          items={shown}
          index={openIndex}
          filterLabel={filter === 'all' ? null : FILTERS.find(({ value }) => value === filter)!.label}
          isOwn={isOwn}
          language={language}
          onStep={(offset) => {
            const next = shown[openIndex + offset];
            if (next) open(next.question.id);
          }}
          onClose={() => setOpenId(null)}
          getReturnFocus={() =>
            [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-question]') ?? [])].find(
              (cell) => cell.dataset.question === lastId.current
            )
          }
        />
      )}
    </div>
  );
}
