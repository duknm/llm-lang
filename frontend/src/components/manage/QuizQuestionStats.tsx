// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nhận câu hỏi của bài học hoặc bài về nhà
// 2026-12-29: câu không có dòng nào thì không vẽ danh sách rỗng
// 2026-12-29: tạo file, câu nào lớp hay sai: lưới số câu kèm phần trăm sai, và cửa sổ một câu với số người chọn từng lựa chọn

import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { QuestionGrid } from '@/components/QuestionGrid';
import {
  Answers,
  QuestionSection,
  QuestionText,
  QuestionWindow,
  numbered,
  passagesOf,
  titledGroups,
} from '@/components/QuestionWindow';
import type { useOpenQuestion } from '@/components/QuestionWindow';
import { optionLetter } from '@/components/QuizQuestionField';
import { StatusText } from '@/components/StatusText';
import { ProgressBar } from '@/components/ui/primitives';
import { cn, languageTextProps } from '@/lib/utils';
import type { CourseQuiz, Language, QuestionStats } from '@/types/api';

/** The number says the same as the color. */
const toneOf = (wrongPercent: number) =>
  wrongPercent >= 60
    ? 'border-danger-line bg-danger-soft text-danger'
    : wrongPercent >= 30
      ? 'border-warning-line bg-warning-soft text-warning'
      : 'border-line-strong text-ink-soft';

function CountLine({ children, learners, total, isRight = false }: {
  children: ReactNode;
  learners: number;
  /** Everyone who answered. */
  total: number;
  isRight?: boolean;
}) {
  return (
    <li
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-3 gap-y-1.5 rounded-lg px-3 py-2 sm:grid-cols-[minmax(0,1fr)_7rem_4.5rem]',
        isRight ? 'bg-success-soft text-success' : 'text-ink-soft'
      )}
    >
      <span className="min-w-0 break-words">{children}</span>{' '}
      <ProgressBar
        // Nobody at all: 0, and not 0 divided by 0.
        value={(learners * 100) / Math.max(total, 1)}
        className="order-last col-span-2 border border-line sm:order-none sm:col-span-1"
      />
      <span className="text-right text-sm tabular-nums">{learners} người</span>
    </li>
  );
}

function StatsBody({ question, language }: { question: QuestionStats; language: Language | null }) {
  const { answeredLearners: total, answers, options, wrongAnswers, blankLearners, unmatchedLearners } = question;
  const rightLabel = question.hasEditedAnswers ? 'Đáp án hiện tại' : 'Đáp án đúng';
  const isChoice = question.type === 'SingleChoice';
  /** Only of a typed answer. */
  const otherWrong = isChoice
    ? 0
    : question.wrongLearners - blankLearners - wrongAnswers.reduce((sum, { learners }) => sum + learners, 0);
  // Everyone may have typed a right answer.
  const hasLines = options.length > 0 || [wrongAnswers.length, otherWrong, unmatchedLearners, blankLearners].some((count) => count > 0);
  return (
    <>
      {!isChoice && (
        <p className="break-words text-sm text-ink-soft">
          {rightLabel}: <Answers texts={answers} hasMarks={false} language={language} />
        </p>
      )}
      {wrongAnswers.length > 0 && (
        <h4 className="text-sm font-semibold text-ink">Câu trả lời sai gặp nhiều nhất</h4>
      )}
      {hasLines && (
        <ul className="space-y-1">
          {options.map(({ text, learners }, index) => {
            const isRight = answers.includes(text);
            return (
              <CountLine key={index} learners={learners} total={total} isRight={isRight}>
                <span className="font-semibold">{optionLetter(index)}.</span>{' '}
                <span {...languageTextProps(language)}>
                  <MarkedText text={text} />
                </span>{' '}
                {isRight && (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold">
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> {rightLabel}
                  </span>
                )}
              </CountLine>
            );
          })}
          {wrongAnswers.map(({ text, learners }) => (
            <CountLine key={text} learners={learners} total={total}>
              <span {...languageTextProps(language)}>{text}</span>
            </CountLine>
          ))}
          {otherWrong > 0 && <CountLine learners={otherWrong} total={total}><em>Câu trả lời sai khác</em></CountLine>}
          {unmatchedLearners > 0 && (
            <CountLine learners={unmatchedLearners} total={total}><em>Lựa chọn không còn trong câu này</em></CountLine>
          )}
          {blankLearners > 0 && <CountLine learners={blankLearners} total={total}><em>Bỏ trống</em></CountLine>}
        </ul>
      )}
      {total === 0 && (
        <p className="text-sm text-ink-muted">
          Chưa có câu trả lời nào: câu này được thêm hoặc sửa đề sau các lần làm.
        </p>
      )}
      {question.hasEditedAnswers && (
        <StatusText tone="warning">
          Câu này đã được sửa sau khi có người làm. Đúng hay sai vẫn tính như lúc nộp, nên có thể không khớp với đáp án
          hiện tại.
        </StatusText>
      )}
    </>
  );
}

/** What is needed of a quiz, in a chapter or as homework. */
export type ClassQuiz = Pick<CourseQuiz, 'language' | 'questions' | 'passages'>;

/** Every question of a quiz with how many got it wrong. Each opens in a window. */
export function QuizQuestionStats({ quiz, openQuestion }: {
  quiz: ClassQuiz;
  openQuestion: ReturnType<typeof useOpenQuestion>;
}) {
  const { language } = quiz;
  const items = numbered(
    quiz.questions.map((question) => ({ ...question, passage: quiz.passages.find(({ id }) => id === question.passageId) }))
  );
  const passages = passagesOf(items.map(({ question }) => question));
  const edited = items.filter(({ question }) => question.hasEditedAnswers).map(({ number }) => number);

  return (
    <div ref={openQuestion.rootRef} className="space-y-5">
      {edited.length > 0 && (
        <StatusText tone="warning">
          Câu {edited.join(', ')} đã được sửa sau khi có người làm, nên số liệu có thể không khớp với đáp án hiện tại.
        </StatusText>
      )}
      {titledGroups(items, passages).map(({ title, passage, items: cells }) => (
        <QuestionSection key={cells[0].question.id} title={title} passage={passage} heading="h3" language={language}>
          <QuestionGrid
            hasLegend={false}
            cells={cells.map(({ question: { id, wrongPercent }, number }) => ({
              id,
              number,
              state: null,
              detail:
                wrongPercent === null
                  ? { text: '–', label: 'chưa ai trả lời', className: 'border-dashed border-line-strong text-ink-soft' }
                  : { text: `${wrongPercent}%`, label: `${wrongPercent} phần trăm sai`, className: toneOf(wrongPercent) },
            }))}
            onPick={(index) => openQuestion.open(cells[index].question.id)}
          />
        </QuestionSection>
      ))}
      <QuestionWindow
        items={items}
        openQuestion={openQuestion}
        language={language}
        renderVerdict={({ wrongLearners, answeredLearners, wrongPercent }) =>
          wrongPercent !== null && (
            <span className="font-semibold tabular-nums text-ink">
              {wrongLearners}/{answeredLearners} người sai ({wrongPercent}%)
            </span>
          )
        }
        renderBody={(question, voice) => (
          <QuestionText question={question} language={language} voice={voice}>
            <StatsBody question={question} language={language} />
          </QuestionText>
        )}
      />
    </div>
  );
}
