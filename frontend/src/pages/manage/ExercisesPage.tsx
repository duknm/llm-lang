// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nút Xóa bộ lọc
// 2026-12-29: tạo file, tab Bài tập: mọi bài có quiz của khóa, gom theo chương, kèm kết quả của lớp

import { useRef } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyCard } from '@/components/EmptyCard';
import { ExerciseRow } from '@/components/manage/ExerciseRow';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, Card, Input, Select, buttonClass } from '@/components/ui/primitives';
import { useAddressFilter } from '@/lib/addressFilter';
import {
  EXERCISE_STATES,
  NO_EXERCISE_FILTER,
  exerciseFilterParams,
  filterExercises,
  readExerciseFilter,
  resultLink,
  useCourseQuizzes,
} from '@/lib/exercises';
import type { ExerciseFilter } from '@/lib/exercises';
import { formatDateTime } from '@/lib/utils';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { CourseQuizSummary } from '@/types/api';

/** In the order they come in. */
function byChapter(quizzes: CourseQuizSummary[]) {
  const chapters = new Map<string, CourseQuizSummary[]>();
  for (const quiz of quizzes) chapters.set(quiz.chapterId, [...(chapters.get(quiz.chapterId) ?? []), quiz]);
  return [...chapters].map(([id, items]) => ({ id, title: items[0].chapterTitle, items }));
}

export function ExercisesPage() {
  const { course } = useManagedCourse();
  const base = `/manage/courses/${course.id}`;
  const query = useCourseQuizzes(course.id);
  const data = shownData(query);
  const [filter, changeFilter] = useAddressFilter(readExerciseFilter, exerciseFilterParams);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const hasRows = Boolean(data && data.learnerCount > 0 && data.quizzes.length > 0);
  const shown = data ? filterExercises(data.quizzes, filter) : [];
  const isFiltered = Boolean(filter.text.trim() || filter.state);

  return (
    <div className="w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="space-y-1">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-bold text-ink">
            Bài tập
          </h2>
          {hasRows && (
            <p className="text-sm text-ink-soft">
              Lớp có <strong className="text-ink">{data!.learnerCount}</strong> người học. Điểm tính theo lần làm gần nhất của
              mỗi người.
            </p>
          )}
        </div>
        {hasRows && (
          <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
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
              <option value="">Mọi bài có quiz</option>
              {Object.entries(EXERCISE_STATES).map(([state, label]) => (
                <option key={state} value={state}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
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
          {hasRows && isFiltered && `Hiện ${shown.length}/${data!.quizzes.length} bài`}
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
      {data && data.quizzes.length === 0 && (
        <EmptyCard pose="sleepy">
          <p className="mb-4">Khóa học chưa có bài nào có quiz. Mở một bài ở tab Nội dung rồi thêm quiz.</p>
          <Link to={base} className={buttonClass('outline', 'lg')}>
            Mở tab Nội dung
          </Link>
        </EmptyCard>
      )}
      {data && data.quizzes.length > 0 && data.learnerCount === 0 && (
        <EmptyCard pose="sleepy">Lớp chưa có người học nào, nên chưa có kết quả.</EmptyCard>
      )}
      {hasRows && shown.length === 0 && <EmptyCard pose="confused">Không có bài nào khớp với bộ lọc.</EmptyCard>}
      {hasRows &&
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
                  />
                ))}
              </ul>
            </Card>
          </section>
        ))}
    </div>
  );
}
