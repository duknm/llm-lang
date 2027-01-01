// LỊCH SỬ THAY ĐỔI
// 2027-01-01: nút "Ghép đề"
// 2026-12-30: thêm nhóm Bài về nhà, nút Giao bài và hai bộ lọc
// 2026-12-29: nút Xóa bộ lọc
// 2026-12-29: tạo file, tab Bài tập: mọi bài có quiz của khóa, gom theo chương, kèm kết quả của lớp

import { useRef } from 'react';
import { Search, Send, Shuffle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isEndpointUnavailableError } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { ExerciseRow } from '@/components/manage/ExerciseRow';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, Card, Input, Select, buttonClass } from '@/components/ui/primitives';
import { useAddressFilter } from '@/lib/addressFilter';
import { durationText, formatDue, useNow } from '@/lib/assignments';
import {
  EXERCISE_STATES,
  MIXED_QUESTIONS,
  NO_EXERCISE_FILTER,
  assignLink,
  exerciseFilterParams,
  filterAssignments,
  filterExercises,
  homeworkLink,
  isWaiting,
  readExerciseFilter,
  resultLink,
  useAssignments,
  useCourseQuizzes,
} from '@/lib/exercises';
import type { ExerciseFilter } from '@/lib/exercises';
import { canMix } from '@/lib/quizMix';
import { formatDateTime } from '@/lib/utils';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { AssignmentSummary, CourseQuizSummary } from '@/types/api';

/** In the order they come in. */
function byChapter(quizzes: CourseQuizSummary[]) {
  const chapters = new Map<string, CourseQuizSummary[]>();
  for (const quiz of quizzes) chapters.set(quiz.chapterId, [...(chapters.get(quiz.chapterId) ?? []), quiz]);
  return [...chapters].map(([id, items]) => ({ id, title: items[0].chapterTitle, items }));
}

function HomeworkRow({ item, courseId, now }: { item: AssignmentSummary; courseId: string; now: number }) {
  const { id, title, dueAt, assignedAt, isForWholeClass, questionCount, learnerCount, lateLearners, overdueLearners } = item;
  const left = Date.parse(dueAt) - now;
  const isDraft = assignedAt === null;
  return (
    <ExerciseRow
      title={title}
      note={
        <>
          <p className="mt-0.5">
            {isDraft && <strong className="mr-1.5 inline-block leading-4 rounded border border-line-strong px-1 text-ink-soft">Nháp</strong>}
            {questionCount > 0 ? `${questionCount} câu` : 'Chưa có đề'} ·{' '}
            {isForWholeClass ? 'Cả lớp' : isDraft ? 'Một số người' : `${learnerCount} người được chọn`}
          </p>
          <p>
            {!isDraft && isWaiting(item) && left > 0 && <strong className="text-ink">Còn {durationText(left)} · </strong>}
            {left <= 0 && 'Đã qua hạn · '}Hạn: {formatDue(dueAt)}
          </p>
        </>
      }
      to={homeworkLink(courseId, id)}
      doneCount={item.submittedLearners}
      doneLabel="đã nộp"
      learnerCount={learnerCount}
      progressNote={[
        lateLearners > 0 && `${lateLearners} nộp trễ`,
        overdueLearners > 0 && `${overdueLearners} quá hạn, chưa nộp`,
      ]
        .filter(Boolean)
        .join(' · ')}
      averagePercent={item.averageScorePercent}
      isDraft={isDraft}
      edit={{ to: `${homeworkLink(courseId, id)}/edit`, label: 'Sửa' }}
    />
  );
}

export function ExercisesPage() {
  const { course } = useManagedCourse();
  const base = `/manage/courses/${course.id}`;
  const query = useCourseQuizzes(course.id);
  const data = shownData(query);
  const [filter, changeFilter] = useAddressFilter(readExerciseFilter, exerciseFilterParams);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const now = useNow();

  // On its own: without it (an older API) the quizzes of the chapters are still there.
  const homeworkQuery = useAssignments(course.id);
  const homework = shownData(homeworkQuery);
  const hasHomework = Boolean(homework && homework.length > 0);
  const shownHomework = homework ? filterAssignments(homework, filter) : [];

  const hasQuizRows = Boolean(data && data.learnerCount > 0 && data.quizzes.length > 0);
  const shown = hasQuizRows ? filterExercises(data!.quizzes, filter) : [];
  const hasRows = hasQuizRows || hasHomework;
  const shownCount = shown.length + shownHomework.length;
  const totalCount = (hasQuizRows ? data!.quizzes.length : 0) + (homework?.length ?? 0);
  const states = Object.entries(EXERCISE_STATES).filter(
    ([state]) => hasHomework || state === filter.state || state === 'taken' || state === 'untaken'
  );
  const isFiltered = Boolean(filter.text.trim() || filter.state);

  return (
    <div className="w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="space-y-1">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-bold text-ink">
            Bài tập
          </h2>
          {hasQuizRows && (
            <p className="text-sm text-ink-soft">
              Lớp có <strong className="text-ink">{data!.learnerCount}</strong> người học. Điểm tính theo lần làm gần nhất của
              mỗi người.
            </p>
          )}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
          {hasRows && (
            <>
              <div className="relative w-full sm:w-56">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type="search"
                  aria-label="Tìm bài"
                  placeholder="Tìm bài..."
                  className="h-11 pl-9 md:h-9"
                  value={filter.text}
                  onChange={(e) => changeFilter({ text: e.target.value })}
                />
              </div>
              <Select
                aria-label="Hiện bài nào"
                className="h-11 w-full sm:w-48 md:h-9"
                value={filter.state}
                onChange={(e) => changeFilter({ state: e.target.value as ExerciseFilter['state'] })}
              >
                <option value="">{hasHomework ? 'Mọi bài tập' : 'Mọi bài có quiz'}</option>
                {states.map(([state, label]) => (
                  <option key={state} value={state}>
                    {label}
                  </option>
                ))}
              </Select>
            </>
          )}
          {homework && canMix(data?.quizzes) && (
            <Link to={assignLink(course.id, MIXED_QUESTIONS)} className={buttonClass('outline', 'md', 'h-11 w-full sm:w-auto md:h-9')}>
              <Shuffle aria-hidden="true" className="h-4 w-4" /> Ghép đề
            </Link>
          )}
          {homework && (
            <Link to={assignLink(course.id)} className={buttonClass('primary', 'md', 'h-11 w-full sm:w-auto md:h-9')}>
              <Send aria-hidden="true" className="h-4 w-4" /> Giao bài
            </Link>
          )}
        </div>
      </div>

      <QueryStatus
        query={query}
        loading="Đang tải kết quả bài tập..."
        fallback="Không tải được kết quả bài tập."
        notFound="Không tìm thấy kết quả bài tập của khóa học."
      />
      {/* A row of its own: next to the search box it would push that away while someone types. */}
      <div className={hasRows && isFiltered ? 'flex flex-wrap items-center gap-x-2.5' : 'sr-only'}>
        {/* Always there: a screen reader only tells about what changes inside it. */}
        <p role="status" className="text-sm text-ink-soft">
          {hasRows && isFiltered && `Hiện ${shownCount}/${totalCount} bài`}
        </p>
        {hasRows && isFiltered && (
          <Button
            variant="ghost"
            className="h-11 px-3 md:h-9"
            onClick={() => {
              changeFilter(NO_EXERCISE_FILTER);
              // This button goes away.
              headingRef.current?.focus();
            }}
          >
            Xóa bộ lọc
          </Button>
        )}
      </div>
      {homeworkQuery.error && !isEndpointUnavailableError(homeworkQuery.error) && (
        <QueryStatus query={homeworkQuery} loading="" fallback="Không tải được bài về nhà." />
      )}
      {shownHomework.length > 0 && (
        <section aria-labelledby="homework-heading" className="space-y-2">
          <h3 id="homework-heading" className="text-sm font-semibold text-ink-soft">
            Bài về nhà
          </h3>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {shownHomework.map((item) => (
                <HomeworkRow key={item.id} item={item} courseId={course.id} now={now} />
              ))}
            </ul>
          </Card>
        </section>
      )}
      {data && data.quizzes.length === 0 && (
        <EmptyCard pose="sleepy">
          <p className="mb-4">
            Khóa học chưa có bài nào có quiz. Mở một bài ở tab Nội dung rồi thêm quiz
            {homework && ', hoặc bấm "Giao bài" để soạn đề riêng'}.
          </p>
          <Link to={base} className={buttonClass('outline', 'lg')}>
            Mở tab Nội dung
          </Link>
        </EmptyCard>
      )}
      {data && data.quizzes.length > 0 && data.learnerCount === 0 && (
        <EmptyCard pose="sleepy">Lớp chưa có người học nào, nên chưa có kết quả.</EmptyCard>
      )}
      {hasRows && shownCount === 0 && <EmptyCard pose="confused">Không có bài nào khớp với bộ lọc.</EmptyCard>}
      {hasQuizRows &&
        byChapter(shown).map((chapter) => (
          <section key={chapter.id} aria-labelledby={`chapter-${chapter.id}`} className="space-y-2">
            <h3 id={`chapter-${chapter.id}`} className="break-words text-sm font-semibold text-ink-soft">
              {chapter.title}
            </h3>
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {chapter.items.map((quiz) => (
                  <ExerciseRow
                    key={quiz.lessonId}
                    title={quiz.title}
                    note={quiz.lastSubmittedAt ? `Nộp gần nhất: ${formatDateTime(quiz.lastSubmittedAt)}` : 'Chưa ai làm'}
                    to={resultLink(course.id, quiz.lessonId)}
                    doneCount={quiz.attemptedLearners}
                    learnerCount={data!.learnerCount}
                    averagePercent={quiz.averageScorePercent}
                    passedCount={quiz.passedLearners}
                    edit={{ to: `${base}/lessons/${quiz.lessonId}/quiz`, label: 'Sửa quiz' }}
                    assign={homework && { to: assignLink(course.id, quiz.lessonId) }}
                  />
                ))}
              </ul>
            </Card>
          </section>
        ))}
    </div>
  );
}
