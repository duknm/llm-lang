// LỊCH SỬ THAY ĐỔI
// 2026-12-31: export QuestionBody cho Sổ câu sai
// 2026-12-29: tách cửa sổ câu sang QuestionWindow để trang kết quả của lớp dùng chung
// 2026-12-29: câu có lựa chọn: báo câu đã sửa sau lần làm, giữ câu trả lời không còn trong các lựa chọn, ghi "(bỏ trống)"; báo bài đọc đã sửa; câu đã đổi đề không tách đôi nhóm của bài đọc
// 2026-12-29: lựa chọn đã chọn chỉ tô đỏ khi biết câu đó sai; câu bỏ trống không có lựa chọn nào được ghi là đã chọn
// 2026-12-29: cửa sổ của câu không có bài đọc cao vừa nội dung; Trước / Sau đứng yên khi chuyển câu
// 2026-12-29: tạo file, xem từng câu của một lần làm: bộ lọc, lưới số câu, cửa sổ một câu; dùng chung cho người học và người dạy (thay danh sách thẻ của AttemptReview, AttemptDetail)

import { useState } from 'react';
import { CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { MarkedText } from '@/components/MarkedText';
import { QuestionGrid, QuestionLegend } from '@/components/QuestionGrid';
import {
  Answers,
  QuestionSection,
  QuestionText,
  QuestionWindow,
  numbered,
  passagesOf,
  titledGroups,
  useOpenQuestion,
} from '@/components/QuestionWindow';
import type { Numbered, ShownQuestion } from '@/components/QuestionWindow';
import { optionLetter } from '@/components/QuizQuestionField';
import { StatusText } from '@/components/StatusText';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, QuestionState } from '@/types/api';

export type AttemptState = 'correct' | 'wrong' | 'skipped';

/** One question of an attempt. */
export interface AttemptQuestion extends ShownQuestion {
  /** Null when the API sent no result for it. */
  state: AttemptState | null;
  givenAnswer: string;
  /** Null when they are not known. */
  correctAnswers: string[] | null;
  /** What happened to the question since then. */
  change?: QuestionState;
  /** Empty when the answer is typed. */
  options?: string[];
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

export function QuestionBody({ question, isOwn, language, voice }: {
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
    <QuestionText question={question} language={language} voice={voice}>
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
    </QuestionText>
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
  const openQuestion = useOpenQuestion();

  const items = numbered(questions);
  const matches = ({ question }: Numbered<AttemptQuestion>) => filter === 'all' || question.state === filter;
  const shown = items.filter(matches);

  const passages = passagesOf(questions);
  const isDeleted = ({ question }: Numbered<AttemptQuestion>) => question.change === 'Deleted';
  // It may belong to a passage, but the API does not say to which: left in its place, it would split that one in two.
  const isUnplaced = ({ question }: Numbered<AttemptQuestion>) => passages.length > 0 && question.change === 'PromptChanged';
  const groups = [
    ...titledGroups(items.filter((item) => !isDeleted(item) && !isUnplaced(item)), passages),
    { passage: null, items: items.filter(isUnplaced), title: 'Câu đã sửa đề sau lần làm' },
    { passage: null, items: items.filter(isDeleted), title: 'Câu đã xóa khỏi quiz' },
  ].filter((group) => group.items.some(matches));

  return (
    <div ref={openQuestion.rootRef} className="space-y-5">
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
        const cells = group.items.filter(matches);
        return (
          <QuestionSection
            key={group.items[0].question.id}
            title={group.title}
            passage={group.passage}
            // Of the whole group, whatever the filter hides.
            note={`${group.items.filter(({ question }) => question.state === 'correct').length}/${group.items.length} đúng`}
            language={language}
          >
            <QuestionGrid
              hasLegend={false}
              cells={cells.map(({ question, number }) => ({ id: question.id, number, state: question.state }))}
              onPick={(index) => openQuestion.open(cells[index].question.id)}
            />
          </QuestionSection>
        );
      })}

      <QuestionWindow
        items={shown}
        openQuestion={openQuestion}
        filterLabel={filter === 'all' ? null : FILTERS.find(({ value }) => value === filter)!.label}
        language={language}
        renderVerdict={({ state }) => {
          if (!state) return null;
          const { text, Icon, className } = VERDICTS[state];
          return (
            <span className={cn('flex items-center gap-1.5 font-semibold', className)}>
              <Icon aria-hidden="true" className="h-4 w-4" /> {text}
            </span>
          );
        }}
        renderBody={(question, voice) => <QuestionBody question={question} isOwn={isOwn} language={language} voice={voice} />}
      />
    </div>
  );
}
