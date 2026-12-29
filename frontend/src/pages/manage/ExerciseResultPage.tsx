// LỊCH SỬ THAY ĐỔI
// 2026-12-29: câu đang mở bị xóa ở nơi khác thì báo và đưa focus về tiêu đề; điểm thấp trước thì không ghi sort trên địa chỉ
// 2026-12-29: tạo file, kết quả của lớp ở một bài: tóm tắt, ai đã làm, ai chưa làm, câu nào hay sai

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Pencil } from 'lucide-react';
import { COVERS_CARD } from '@/components/CourseCard';
import { EmptyCard } from '@/components/EmptyCard';
import { QuizQuestionStats } from '@/components/manage/QuizQuestionStats';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { useOpenQuestion } from '@/components/QuestionWindow';
import { StatusText } from '@/components/StatusText';
import { Card, ProgressBar, Select, buttonClass } from '@/components/ui/primitives';
import { TAKER_SORTS, findHardest, resultLink, sortTakers, takerLink, toTakerSort, useCourseQuiz } from '@/lib/exercises';
import type { TakerSort } from '@/lib/exercises';
import { cn, formatDateTime } from '@/lib/utils';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { CourseQuiz, QuizLearner } from '@/types/api';

const tileClass = 'flex min-w-0 flex-col gap-0.5 p-4 text-left';

function TileText({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <>
      <span className="text-xs text-ink-muted">{label}</span>{' '}
      <span className="text-2xl font-bold tabular-nums text-ink">{value}</span>{' '}
      <span className="text-xs text-ink-soft">{note}</span>
    </>
  );
}

function Tiles({ quiz, onOpen }: { quiz: CourseQuiz; onOpen: (questionId: string) => void }) {
  const { attemptedLearners: attempted, learnerCount } = quiz;
  const hardest = findHardest(quiz.questions);
  const tiles: { label: string; value: string; note: string }[] = [
    {
      label: 'Đã làm',
      value: `${attempted}/${learnerCount}`,
      note: attempted < learnerCount ? `${learnerCount - attempted} người chưa làm` : 'Cả lớp đã làm',
    },
    {
      label: 'Điểm trung bình',
      value: attempted > 0 ? `${quiz.averageScorePercent}%` : '–',
      note: attempted > 0 ? `cao nhất ${quiz.highestScorePercent}%, thấp nhất ${quiz.lowestScorePercent}%` : 'Chưa ai làm',
    },
    { label: 'Đạt', value: attempted > 0 ? `${quiz.passedLearners}/${attempted}` : '–', note: `hiện cần ${quiz.passPercent}% để đạt` },
  ];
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
              value={`Câu ${quiz.questions.indexOf(hardest) + 1}`}
              note={`${hardest.wrongLearners}/${hardest.answeredLearners} người sai`}
            />
          </button>
        ) : (
          <Card className={cn(tileClass, 'flex-1')}>
            <TileText label="Sai nhiều nhất" value="–" note={attempted > 0 ? 'Chưa ai sai câu nào' : 'Chưa ai làm'} />
          </Card>
        )}
      </li>
    </ul>
  );
}

function TakerRow({ taker, to }: { taker: QuizLearner; to: string }) {
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-3 text-sm hover:bg-raised sm:grid-cols-[minmax(0,1fr)_7.5rem_4.5rem_auto]">
      <div className="min-w-0">
        <Link
          to={to}
          // Tells that the previous history entry is this page.
          state={{ openedFromPage: true }}
          title={taker.email}
          className={`break-words font-semibold text-ink hover:text-accent-text ${COVERS_CARD} after:rounded-none`}
        >
          {taker.displayName}
        </Link>
        <p className="text-xs text-ink-muted">
          {formatDateTime(taker.submittedAt)} · {taker.attemptCount} lần làm
          {taker.attemptCount > 1 && ` · cao nhất ${taker.bestScorePercent}%`}
        </p>
      </div>
      <ProgressBar value={taker.scorePercent} className="hidden border border-line sm:block" />
      <p className="text-right">
        <strong className="block tabular-nums text-ink">{taker.scorePercent}%</strong>{' '}
        <span className={cn('text-xs', taker.passed ? 'text-success' : 'text-danger')}>{taker.passed ? 'Đạt' : 'Chưa đạt'}</span>
      </p>
      <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted" />
    </li>
  );
}

function Takers({ quiz, courseId }: { quiz: CourseQuiz; courseId: string }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sort = toTakerSort(searchParams.get('sort'));
  const { attempted, notAttempted, attemptedLearners } = quiz;
  const notAttemptedCount = quiz.learnerCount - attemptedLearners;
  const hiddenCount = notAttemptedCount - notAttempted.length;
  return (
    <section aria-labelledby="takers-heading" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="takers-heading" className="text-lg font-bold text-ink">
          Học viên đã làm ({attemptedLearners})
        </h2>
        {attempted.length > 1 && (
          <Select
            aria-label="Sắp xếp học viên"
            className="h-11 w-48 md:h-9"
            value={sort}
            onChange={(e) =>
              navigate(resultLink(courseId, quiz.lessonId, e.target.value as TakerSort), { replace: true, preventScrollReset: true })
            }
          >
            {(Object.keys(TAKER_SORTS) as TakerSort[]).map((key) => (
              <option key={key} value={key}>
                {TAKER_SORTS[key].label}
              </option>
            ))}
          </Select>
        )}
      </div>
      {attemptedLearners > attempted.length && (
        <StatusText tone="warning">
          Đang hiện {attempted.length}/{attemptedLearners} người, theo thứ tự ghi danh. Mọi cách sắp xếp chỉ đúng trong phần
          đang hiện; các con số khác tính trên cả lớp.
        </StatusText>
      )}
      {attempted.length === 0 ? (
        <EmptyCard pose="sleepy">Chưa ai làm bài này.</EmptyCard>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {sortTakers(attempted, sort).map((taker) => (
              <TakerRow key={taker.userId} taker={taker} to={takerLink(courseId, quiz.lessonId, taker.userId, sort)} />
            ))}
          </ul>
        </Card>
      )}
      {notAttemptedCount > 0 && (
        <p className="break-words rounded-xl border border-dashed border-line-strong px-4 py-3 text-sm text-ink-soft">
          <strong className="text-ink">Chưa làm ({notAttemptedCount}):</strong>{' '}
          {notAttempted.map(({ displayName }) => displayName).join(', ')}
          {hiddenCount > 0 && ` và ${hiddenCount} người khác`}
        </p>
      )}
    </section>
  );
}

/** How the class did at one lesson. `?sort=` is the order of its learners, which their attempts then follow. */
export function ExerciseResultPage() {
  const lessonId = useParams().lessonId!;
  const { course } = useManagedCourse();
  const base = `/manage/courses/${course.id}`;
  const query = useCourseQuiz(course.id, lessonId);
  const quiz = shownData(query);
  const openQuestion = useOpenQuestion();
  const { openId, close } = openQuestion;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const questionsRef = useRef<HTMLHeadingElement>(null);
  /** The question that was open is not in the quiz any more. */
  const [isGone, setIsGone] = useState(false);
  const hasQuestions = Boolean(quiz && quiz.learnerCount > 0 && quiz.attemptedLearners > 0);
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
  const title =
    quiz?.title ?? course.chapters.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId)?.title ?? 'Kết quả bài tập';

  let content: ReactNode = null;
  if (quiz?.learnerCount === 0) {
    content = <EmptyCard pose="sleepy">Lớp chưa có người học nào, nên chưa có kết quả.</EmptyCard>;
  } else if (quiz) {
    content = (
      <>
        {!hasQuestions && goneNotice}
        <Tiles quiz={quiz} onOpen={(id) => open(id, true)} />
        <div className="grid items-start gap-8 xl:grid-cols-2">
          <Takers quiz={quiz} courseId={course.id} />
          {hasQuestions && (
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
          )}
        </div>
      </>
    );
  }

  return (
    <div className="w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6">
      <div>
        <Link to={`${base}/exercises`} className={buttonClass('ghost', 'md', '-ml-3 h-11 px-3 md:h-9')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Mọi bài tập
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h2 ref={titleRef} tabIndex={-1} className="break-words text-xl font-bold text-ink">
              {title}
            </h2>
            {quiz && quiz.attemptedLearners > 0 && (
              <p className="text-sm text-ink-soft">Mọi con số tính theo lần làm gần nhất của mỗi người.</p>
            )}
          </div>
          {quiz && (
            <Link to={`${base}/lessons/${lessonId}/quiz`} className={buttonClass('outline', 'md', 'h-11 md:h-9')}>
              <Pencil aria-hidden="true" className="h-4 w-4" /> Sửa quiz
            </Link>
          )}
        </div>
      </div>
      <QueryStatus
        query={query}
        loading="Đang tải kết quả của bài..."
        fallback="Không tải được kết quả của bài."
        notFound="Bài này không còn trong khóa, hoặc không còn quiz."
      />
      {content}
    </div>
  );
}
