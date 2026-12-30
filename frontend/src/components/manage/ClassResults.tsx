// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file (tách từ ExerciseResultPage), phần chung của kết quả một quiz và một bài về nhà: ô tóm tắt, câu nào lớp hay sai

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { QuizQuestionStats } from '@/components/manage/QuizQuestionStats';
import type { ClassQuiz } from '@/components/manage/QuizQuestionStats';
import { useOpenQuestion } from '@/components/QuestionWindow';
import { StatusText } from '@/components/StatusText';
import { Card } from '@/components/ui/primitives';
import { findHardest } from '@/lib/exercises';
import { cn } from '@/lib/utils';
import type { QuestionStats } from '@/types/api';

const tileClass = 'flex min-w-0 flex-col gap-0.5 p-4 text-left';

export interface Tile {
  label: string;
  value: string;
  note: string;
}

function TileText({ label, value, note }: Tile) {
  return (
    <>
      <span className="text-xs text-ink-muted">{label}</span>{' '}
      <span className="text-2xl font-bold tabular-nums text-ink">{value}</span>{' '}
      <span className="text-xs text-ink-soft">{note}</span>
    </>
  );
}

/** The numbers about the class, and last the question that went worst, which opens. */
export function ResultTiles({ tiles, questions, hasAttempts, onOpen }: {
  tiles: Tile[];
  questions: QuestionStats[];
  hasAttempts: boolean;
  onOpen: (questionId: string) => void;
}) {
  const hardest = findHardest(questions);
  return (
    <ul aria-label="Tóm tắt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <li key={tile.label} className="flex">
          <Card className={cn(tileClass, 'flex-1')}>
            <TileText {...tile} />
          </Card>
        </li>
      ))}
      <li className="flex">
        {hardest ? (
          <button
            type="button"
            onClick={() => onOpen(hardest.id)}
            className={cn(tileClass, 'flex-1 rounded-xl border border-line-strong bg-surface shadow-sm hover:bg-raised')}
          >
            <TileText
              label="Sai nhiều nhất"
              value={`Câu ${questions.indexOf(hardest) + 1}`}
              note={`${hardest.wrongLearners}/${hardest.answeredLearners} người sai`}
            />
          </button>
        ) : (
          <Card className={cn(tileClass, 'flex-1')}>
            <TileText label="Sai nhiều nhất" value="–" note={hasAttempts ? 'Chưa ai sai câu nào' : 'Chưa ai làm'} />
          </Card>
        )}
      </li>
    </ul>
  );
}

/**
 * "Câu nào lớp hay sai" and its window, which the tile above opens too.
 * @param quiz undefined until it is loaded
 * @param hasQuestions whether `section` is on the page: not before anyone has done the quiz
 * @param titleRef gets the focus when the open question is gone, and the section with it
 */
export function useClassQuestions(quiz: ClassQuiz | undefined, hasQuestions: boolean, titleRef: RefObject<HTMLElement>) {
  const openQuestion = useOpenQuestion();
  const { openId, close } = openQuestion;
  const questionsRef = useRef<HTMLHeadingElement>(null);
  /** The question that was open is not in the quiz any more. */
  const [isGone, setIsGone] = useState(false);
  const isInQuiz = Boolean(quiz?.questions.some(({ id }) => id === openId));

  // Loaded again after a change elsewhere: the window went away by itself, and the focus with it.
  useEffect(() => {
    if (openId === null || (hasQuestions && isInQuiz)) return;
    // Or it would open by itself when the question is back.
    close();
    setIsGone(Boolean(quiz) && !isInQuiz);
    (questionsRef.current ?? titleRef.current)?.focus();
  });

  const open = (id: string, isFromElsewhere?: boolean) => {
    setIsGone(false);
    openQuestion.open(id, isFromElsewhere);
  };
  // Always there: a screen reader only tells about what changes inside it.
  const goneNotice = (
    <div role="status">{isGone && <StatusText tone="warning">Câu vừa xem không còn trong quiz.</StatusText>}</div>
  );
  return {
    open,
    /** For the page to show while `section` is missing. */
    goneNotice: hasQuestions ? null : goneNotice,
    section: quiz && hasQuestions && (
      <section aria-labelledby="questions-heading" className="min-w-0 space-y-3">
        <h2 ref={questionsRef} tabIndex={-1} id="questions-heading" className="text-lg font-bold text-ink">
          Câu nào lớp hay sai
        </h2>
        {goneNotice}
        <p className="text-sm text-ink-soft">
          Số dưới là phần trăm người làm sai, tính cả bỏ trống. Bấm một câu để xem đề và mọi người đã chọn gì.
        </p>
        <QuizQuestionStats quiz={quiz} openQuestion={{ ...openQuestion, open }} />
      </section>
    ),
  };
}
