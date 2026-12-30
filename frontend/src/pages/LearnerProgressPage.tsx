// LỊCH SỬ THAY ĐỔI
// 2026-12-30: đi từ bài về nhà: quay lại và Người trước / Người sau theo bài đó
// 2026-12-29: bài không có quiz thì ghi rõ, không ghi là chưa làm
// 2026-12-29: bài làm mở từ tab Bài tập thì quay về bài đó, người trước / sau đi theo danh sách người đã làm
// 2026-12-29: danh sách lớp bên trái, người trước / sau, bản đồ bài học, còn yếu gom theo bài; xem lần làm là cả trang thay cho cửa sổ, mở được bằng ?lesson=
// 2026-12-29: nằm trong khung chung của khóa; link về tab Học viên
// 2026-12-28: mở hay đóng một lần làm thì trang giữ nguyên chỗ đang cuộn
// 2026-12-24: màu theo vai trò, mèo ở danh sách trống
// 2026-12-24: 403 và 404 thì không giữ dữ liệu cũ
// 2026-12-23: đóng lần làm mở từ trong trang thì lùi lại, để Back một lần là về trang lớp; chữ dài không tràn ngang
// 2026-12-23: tạo file

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CircleAlert } from 'lucide-react';
import { apiClient } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { LearnerAttemptView, useLearnerAttempt } from '@/components/manage/LearnerAttemptView';
import { LearnerNavList, LearnerSteps } from '@/components/manage/LearnerNav';
import { LessonMap } from '@/components/manage/LessonMap';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { SplitView } from '@/components/SplitView';
import { WeakItemText } from '@/components/WeakItemText';
import { ProgressBar, buttonClass } from '@/components/ui/primitives';
import {
  homeworkLink,
  homeworkTakerLink,
  readHomeworkTakerLink,
  readTakerLink,
  resultLink,
  sortTakers,
  takerLink,
  useAssignmentResults,
  useCourseQuiz,
} from '@/lib/exercises';
import { learnerSearch, sortLearners, toLearnerSort } from '@/lib/learners';
import { cn, formatDateTime } from '@/lib/utils';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';
import type { ChapterWithLessons, LearnerAttempt, LearnerProgress, WeakItem } from '@/types/api';

const backClass = buttonClass('ghost', 'md', '-ml-3 h-11 px-3 md:h-9');

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-lg font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Props of a link that opens an attempt. `place` tells apart two links to the same one, to come back to the right one. */
type AttemptLink = (attemptId: string, place: string) => ReturnType<typeof attemptLink>;
const attemptLink = (sort: string, attemptId: string, place: string, onOpen: (place: string) => void) => ({
  to: { search: learnerSearch(sort, { attempt: attemptId }) },
  // Tells that the previous history entry is this page without the attempt.
  state: { openedFromPage: true },
  'data-place': `${place}:${attemptId}`,
  onClick: () => onOpen(`${place}:${attemptId}`),
});

function AttemptRow({ attempt, linkTo }: { attempt: LearnerAttempt; linkTo: AttemptLink }) {
  const Icon = attempt.passed ? CheckCircle2 : CircleAlert;
  return (
    <li>
      <Link
        {...linkTo(attempt.id, 'list')}
        className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 rounded-lg px-2 py-2 text-sm hover:bg-raised focus-visible:-outline-offset-2"
      >
        <span className="min-w-0 flex-1 basis-48">
          <span className="block break-words font-medium text-accent-text">{attempt.lessonTitle}</span>{' '}
          <span className="block text-xs text-ink-muted">
            {formatDateTime(attempt.submittedAt)}
            {attempt.isLatest && ' · Gần nhất của bài'}
          </span>
        </span>{' '}
        <span className={cn('flex shrink-0 items-center gap-1.5 tabular-nums', attempt.passed ? 'text-success' : 'text-danger')}>
          <Icon aria-hidden="true" className="h-4 w-4" />
          Đúng {attempt.correctCount}/{attempt.totalCount} ({attempt.scorePercent}%) · {attempt.passed ? 'Đạt' : 'Chưa đạt'}
        </span>
      </Link>
    </li>
  );
}

/** By lesson, in the order of the course. An item that is still wrong in two lessons is in both. */
function weakByLesson(data: LearnerProgress) {
  const groups = new Map<string, { title: string; items: WeakItem[] }>(
    data.lessons.map((lesson) => [lesson.lessonId, { title: lesson.title, items: [] }])
  );
  for (const item of data.weakWords) {
    for (const { id, title } of item.lessons) {
      if (!groups.has(id)) groups.set(id, { title, items: [] });
      groups.get(id)!.items.push(item);
    }
  }
  return [...groups].flatMap(([id, group]) => (group.items.length > 0 ? { id, ...group } : []));
}

function LearnerDetails({ data, chapters, linkTo }: {
  data: LearnerProgress;
  chapters: ChapterWithLessons[];
  linkTo: AttemptLink;
}) {
  const { learner } = data;
  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-2 text-sm text-ink-soft">
        <p>
          Đã xong {learner.completedLessons}/{learner.totalLessons} bài ({learner.progressPercent}%)
        </p>
        <ProgressBar value={learner.progressPercent} />
        <p>
          {learner.lastActivityAt ? `Học gần nhất: ${formatDateTime(learner.lastActivityAt)}` : 'Chưa học'} · Ghi danh:{' '}
          {formatDateTime(learner.enrolledAt)}
        </p>
      </div>

      <div className="grid gap-8 xl:grid-cols-2">
        <Section id="attempts-heading" title="Bài đã làm">
          {data.recentAttempts.length === 0 ? (
            <EmptyCard pose="sleepy">Chưa làm quiz nào.</EmptyCard>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {data.recentAttempts.map((attempt) => (
                <AttemptRow key={attempt.id} attempt={attempt} linkTo={linkTo} />
              ))}
            </ul>
          )}
          {data.attemptTotal > data.recentAttempts.length && (
            <p className="text-sm text-ink-muted">
              Đang hiện {data.recentAttempts.length} lần gần nhất trong tổng {data.attemptTotal} lần.
            </p>
          )}
        </Section>

        <Section id="lessons-heading" title="Bản đồ bài học">
          {data.lessons.length === 0 ? (
            <EmptyCard>Khóa học chưa có bài nào.</EmptyCard>
          ) : (
            <LessonMap chapters={chapters} lessons={data.lessons} linkTo={(_, attemptId) => linkTo(attemptId, 'map')} />
          )}
        </Section>
      </div>

      <Section id="weak-heading" title={`Còn yếu (${data.weakTotal})`}>
        <p className="text-sm text-ink-muted">
          Còn sai ở lần làm gần nhất của mỗi quiz. Số lần sai tính cả các lần làm trước. Mục còn sai ở nhiều bài thì hiện ở
          từng bài.
        </p>
        {data.weakWords.length === 0 ? (
          <EmptyCard pose={data.attemptTotal === 0 ? undefined : 'happy'}>
            {data.attemptTotal === 0 ? 'Chưa làm quiz nào.' : 'Không còn yếu từ nào.'}
          </EmptyCard>
        ) : (
          <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-2">
            {weakByLesson(data).map(({ id, title, items }) => (
              <section key={id} aria-label={title} className="min-w-0">
                <h3 className="break-words border-b border-line pb-1.5 text-sm font-semibold text-ink">
                  {title} <span className="font-normal text-ink-muted">({items.length})</span>
                </h3>
                <ul className="divide-y divide-line">
                  {items.map((item) => (
                    <li
                      key={`${item.isQuestion}:${item.text}`}
                      className="flex flex-col justify-between gap-1 py-2 text-sm sm:flex-row sm:items-center sm:gap-3"
                    >
                      <WeakItemText item={item} language={data.language} hasLessons={false} />
                      <p className="shrink-0 text-ink-soft">Đã sai {item.wrongCount} lần</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {data.weakTotal > data.weakWords.length && (
          <p className="text-sm text-ink-muted">
            Đang hiện {data.weakWords.length}/{data.weakTotal} mục.
          </p>
        )}
      </Section>
    </div>
  );
}

/**
 * One learner of a class. `?attempt=` shows one of their attempts instead, and `?lesson=` the latest one at that lesson,
 * which is how to go through a class lesson by lesson. `?sort=` is the order of the class. Opened from the results of a
 * lesson (`takerLink`) or of homework (`homeworkTakerLink`), the way back and the learners next to this one are those of
 * that page.
 */
export function LearnerProgressPage() {
  const params = useParams();
  const userId = params.userId!;
  const { course } = useManagedCourse();
  const courseId = course.id;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const sort = toLearnerSort(searchParams.get('sort'));

  const exercise = readTakerLink(searchParams);
  const takersQuery = useCourseQuiz(courseId, exercise?.lessonId);
  const takers = exercise && shownData(takersQuery)?.attempted;

  const assignmentId = readHomeworkTakerLink(searchParams);
  const submitters = shownData(useAssignmentResults(assignmentId ?? undefined))?.learners.filter((l) => l.latestAttemptId);

  const classQuery = useQuery({
    queryKey: ['manage-course-learners', courseId],
    queryFn: () => apiClient.getCourseLearners(courseId),
    enabled: !exercise && !assignmentId,
  });
  const classData = shownData(classQuery);
  const learners = classData && sortLearners(classData.learners, sort);
  const query = useQuery({
    queryKey: ['manage-learner-progress', courseId, userId],
    queryFn: () => apiClient.getLearnerProgress(courseId, userId),
  });
  const data = shownData(query);
  const learner = data?.learner ?? (submitters ?? takers ?? learners)?.find((l) => l.userId === userId);

  const wantedAttempt = searchParams.get('attempt');
  const wantedLesson = wantedAttempt ? null : searchParams.get('lesson');
  const isAttempt = Boolean(wantedAttempt || wantedLesson);
  // Not from `recentAttempts`: those are only the last 20.
  const latest = data?.lessons.find((lesson) => lesson.lessonId === wantedLesson);
  const attemptId = wantedAttempt ?? latest?.latestAttemptId ?? null;
  const attemptQuery = useLearnerAttempt(courseId, userId, attemptId);
  const attempt = shownData(attemptQuery)?.attempt;
  const lessonId = wantedLesson ?? attempt?.lessonId;

  const linkOf = (id: string, extra?: Record<string, string>) =>
    `/manage/courses/${courseId}/learners/${id}${learnerSearch(sort, extra)}`;

  const isGoingBack = useRef(false);
  useEffect(() => {
    isGoingBack.current = false;
  }, [location]);
  // Closing leaves no trace in the history, so one Back is enough to return to the class.
  const closeAttempt = (event: MouseEvent) => {
    if (!location.state?.openedFromPage || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    // Going back takes a moment: a second click must not go back twice.
    if (isGoingBack.current) return;
    isGoingBack.current = true;
    navigate(-1);
  };

  /** The link that opened the last attempt, to find the place again. */
  const openedPlace = useRef<string | null>(null);
  const isLoaded = Boolean(data);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasAttempt = useRef(isAttempt);
  useEffect(() => {
    if (wasAttempt.current === isAttempt) return;
    if (isAttempt) headingRef.current?.focus();
    // The page is there again, but its data may have to be loaded.
    else if (!isLoaded) return;
    else {
      const link = [...document.querySelectorAll<HTMLElement>('[data-place]')].find(
        (element) => element.dataset.place === openedPlace.current
      );
      (link ?? headingRef.current)?.focus();
      openedPlace.current = null;
    }
    wasAttempt.current = isAttempt;
  }, [isAttempt, isLoaded]);

  const steps = (extra?: Record<string, string>) => (
    <LearnerSteps learners={learners} userId={userId} onOpen={(id) => navigate(linkOf(id, extra), { replace: true })} />
  );
  const openTaker = (to: string) =>
    // The state stays: the way back is the same for all of them.
    navigate(to, { replace: true, state: location.state });
  const homeworkSteps = assignmentId && (
    <LearnerSteps
      learners={submitters}
      userId={userId}
      onOpen={(id) =>
        openTaker(homeworkTakerLink(courseId, assignmentId, id, submitters!.find((l) => l.userId === id)!.latestAttemptId!))
      }
    />
  );
  const takerSteps = exercise && (
    <LearnerSteps
      learners={takers ? sortTakers(takers, exercise.sort) : undefined}
      userId={userId}
      onOpen={(id) => openTaker(takerLink(courseId, exercise.lessonId, id, exercise.sort))}
    />
  );

  if (isAttempt) {
    const [backLink, backLabel] = assignmentId
      ? [homeworkLink(courseId, assignmentId), 'Về kết quả của bài']
      : exercise
        ? [resultLink(courseId, exercise.lessonId, exercise.sort), 'Về kết quả của bài']
        : [linkOf(userId), 'Về trang của người học'];
    return (
      <div className="relative space-y-5 px-4 py-4 sm:px-6 md:min-h-0 md:flex-1 md:overflow-y-auto">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <Link to={backLink} replace onClick={closeAttempt} className={backClass}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> {backLabel}
          </Link>
          {homeworkSteps || takerSteps || (lessonId && steps({ lesson: lessonId }))}
        </div>
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="break-words rounded text-xl font-bold text-ink">
            {attempt?.lessonTitle ?? latest?.title ?? 'Bài làm'}
          </h2>
          <p className="break-words text-ink-soft">{learner?.displayName}</p>
        </div>
        {attemptId ? (
          <LearnerAttemptView query={attemptQuery} />
        ) : data ? (
          <EmptyCard>
            {!latest
              ? 'Bài học này không còn trong khóa.'
              : latest.hasQuiz
                ? `${data.learner.displayName} chưa làm bài này.`
                : 'Bài này không có quiz.'}
          </EmptyCard>
        ) : (
          <QueryStatus
            query={query}
            loading="Đang tìm lần làm gần nhất..."
            fallback="Không tải được tiến độ của người học."
            notFound="Không tìm thấy người học này trong khóa học."
          />
        )}
      </div>
    );
  }

  return (
    <SplitView
      from="lg"
      listLabel="Danh sách lớp"
      list={<LearnerNavList query={classQuery} learners={learners} userId={userId} linkOf={(id) => linkOf(id)} />}
      contentLabel="Người học"
      contentKey={userId}
      isContentOpen
      content={
        <div className="space-y-6 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <Link to={`/manage/courses/${courseId}/learners${learnerSearch(sort)}`} className={backClass}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Học viên của khóa
            </Link>
            {steps()}
          </div>
          <div>
            <h2 ref={headingRef} tabIndex={-1} className="break-words rounded text-2xl font-bold text-ink">
              {learner?.displayName ?? 'Người học'}
            </h2>
            <p className="break-all text-sm text-ink-muted">{learner?.email}</p>
          </div>
          <QueryStatus
            query={query}
            loading="Đang tải tiến độ của người học..."
            fallback="Không tải được tiến độ của người học."
            notFound="Không tìm thấy người học này trong khóa học."
          />
          {data && (
            <LearnerDetails
              data={data}
              chapters={course.chapters}
              linkTo={(id, place) => attemptLink(sort, id, place, (opened) => (openedPlace.current = opened))}
            />
          )}
        </div>
      }
    />
  );
}
