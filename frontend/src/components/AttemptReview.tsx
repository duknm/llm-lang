// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, kết quả từng câu có bộ lọc và bảng số câu (tách từ QuizSection)

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, ChevronRight, MinusCircle, XCircle } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { QuestionGrid } from '@/components/QuestionGrid';
import type { QuestionState } from '@/components/QuestionGrid';
import { QuizPassageText } from '@/components/QuizPassageText';
import { AudioPrompt, optionLetter } from '@/components/QuizQuestionField';
import { Card } from '@/components/ui/primitives';
import { useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, QuizAnswerResult, QuizPassage, QuizQuestion } from '@/types/api';

type Filter = 'all' | 'wrong' | 'skipped';

const VERDICTS = {
  correct: { text: 'Đúng', Icon: CheckCircle2, className: 'text-success' },
  wrong: { text: 'Sai', Icon: XCircle, className: 'text-danger' },
  skipped: { text: 'Bỏ trống', Icon: MinusCircle, className: 'text-ink-soft' },
};

interface ReviewedQuestion {
  question: QuizQuestion;
  answer: string;
  result: QuizAnswerResult | undefined;
  /** Null when the API sent no result for it. */
  state: Extract<QuestionState, 'correct' | 'wrong' | 'skipped'> | null;
}

function OptionLine({ letter, option, isRight, isChosen, language }: {
  letter: string;
  option: string;
  isRight: boolean;
  isChosen: boolean;
  language: Language | null;
}) {
  const note = isChosen ? (isRight ? 'Bạn chọn, đúng' : 'Bạn chọn') : isRight ? 'Đáp án đúng' : null;
  const Icon = isRight ? CheckCircle2 : XCircle;
  return (
    <li
      className={cn(
        'flex flex-wrap items-baseline gap-x-2 rounded-lg px-3 py-2 text-ink-soft',
        isRight ? 'bg-success-soft text-success' : isChosen && 'bg-danger-soft text-danger'
      )}
    >
      <span className="font-semibold">{letter}.</span>{' '}
      <span {...languageTextProps(language)} className="min-w-0 flex-1 break-words">
        <MarkedText text={option} />
      </span>{' '}
      {note && (
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Icon aria-hidden="true" className="h-3.5 w-3.5" /> {note}
        </span>
      )}
    </li>
  );
}

function ReviewItem({ item, number, passage, language, voice }: {
  item: ReviewedQuestion;
  number: number;
  passage: QuizPassage | null;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
}) {
  const { question, answer, result, state } = item;
  const verdict = state && VERDICTS[state];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="rounded-lg bg-ink px-3 py-1 text-sm font-bold text-page">Câu {number}</h2>
        {verdict && (
          <span className={cn('flex items-center gap-1.5 text-sm font-semibold', verdict.className)}>
            <verdict.Icon aria-hidden="true" className="h-4 w-4" /> {verdict.text}
          </span>
        )}
      </div>
      {passage && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-accent-text [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
            Xem bài đọc
          </summary>
          <div className="rounded-xl bg-raised p-4">
            <QuizPassageText passage={passage} language={language} />
          </div>
        </details>
      )}
      <p {...languageTextProps(language)} className="font-medium text-ink whitespace-pre-line break-words">
        <MarkedText text={question.prompt} />
      </p>
      {question.audioText && <AudioPrompt text={question.audioText} language={language} voice={voice} />}

      {question.type === 'SingleChoice' ? (
        <ul className="space-y-1">
          {question.options.map((option, index) => (
            <OptionLine
              key={option}
              letter={optionLetter(index)}
              option={option}
              isRight={Boolean(result?.correctAnswers.includes(option))}
              isChosen={option === answer}
              language={language}
            />
          ))}
        </ul>
      ) : (
        <div className="space-y-1 text-sm text-ink-soft">
          {answer.trim() && (
            <p className="break-words">
              Bạn trả lời: <strong {...languageTextProps(language)}>{answer}</strong>
            </p>
          )}
          {result && !result.isCorrect && (
            <p className="break-words">
              Đáp án đúng: <strong {...languageTextProps(language)}>{result.correctAnswers.join(' / ')}</strong>
            </p>
          )}
        </div>
      )}
      {result?.explanation && (
        <p className="text-sm text-ink-soft whitespace-pre-line break-words">
          <strong>Giải thích:</strong> <MarkedText text={result.explanation} />
        </p>
      )}
    </div>
  );
}

/** A graded attempt, question by question. Only shows what it is given; `children` go above the numbers. */
export function AttemptReview({
  questions,
  passages,
  answers,
  results,
  language,
  children,
}: {
  questions: QuizQuestion[];
  passages: QuizPassage[];
  /** By question id. */
  answers: Record<string, string>;
  results: QuizAnswerResult[];
  language: Language | null;
  children?: ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  /** Object, so that the same number can be picked twice. */
  const [picked, setPicked] = useState<{ id: string } | null>(null);
  const pickedRef = useRef<HTMLLIElement>(null);
  const voice = useVoice(language?.ttsLocale);

  useEffect(() => {
    if (!picked) return;
    pickedRef.current?.scrollIntoView({ block: 'start' });
    pickedRef.current?.focus({ preventScroll: true });
  }, [picked]);

  const items = questions.map((question): ReviewedQuestion => {
    const answer = answers[question.id] ?? '';
    const result = results.find((r) => r.questionId === question.id);
    return { question, answer, result, state: result ? (result.isCorrect ? 'correct' : answer.trim() ? 'wrong' : 'skipped') : null };
  });
  const matches = (item: ReviewedQuestion) => filter === 'all' || item.state === filter;
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Tất cả', count: items.length },
    { value: 'wrong', label: 'Câu sai', count: items.filter((item) => item.state === 'wrong').length },
    { value: 'skipped', label: 'Bỏ trống', count: items.filter((item) => item.state === 'skipped').length },
  ];

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <aside
        aria-label="Kết quả"
        className="min-w-0 space-y-5 lg:sticky lg:top-[calc(1.5rem+var(--notice-height))] lg:order-last lg:max-h-[calc(100dvh-3rem-var(--notice-height))] lg:overflow-y-auto lg:p-1"
      >
        {children}
        <QuestionGrid
          cells={items.map((item) => ({ id: item.question.id, state: item.state }))}
          onPick={(index) => {
            if (!matches(items[index])) setFilter('all');
            setPicked({ id: questions[index].id });
          }}
        />
      </aside>

      <section aria-label="Từng câu" className="min-w-0 space-y-4">
        <div role="group" aria-label="Lọc câu" className="flex flex-wrap gap-2">
          {filters.map(({ value, label, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm font-medium',
                filter === value ? 'border-ink bg-ink text-page' : 'border-line-strong text-ink-soft hover:bg-raised'
              )}
            >
              {label} ({count})
            </button>
          ))}
        </div>
        {items.some(matches) ? (
          <ol className="space-y-4">
            {items.map(
              (item, index) =>
                matches(item) && (
                  <li key={item.question.id} ref={picked?.id === item.question.id ? pickedRef : undefined} tabIndex={-1}>
                    <Card className="p-4 sm:p-6">
                      <ReviewItem
                        item={item}
                        number={index + 1}
                        passage={passages.find((p) => p.id === item.question.passageId) ?? null}
                        language={language}
                        voice={voice}
                      />
                    </Card>
                  </li>
                )
            )}
          </ol>
        ) : (
          <p role="status" className="py-8 text-center text-sm text-ink-muted">
            Không có câu nào.
          </p>
        )}
      </section>
    </div>
  );
}
