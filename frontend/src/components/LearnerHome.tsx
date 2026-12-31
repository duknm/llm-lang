// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm dòng số câu sai cần làm lại
// 2026-12-30: thêm khung Bài cần nộp
// 2026-12-29: khóa khác là các thẻ (CourseCards)
// 2026-12-29: Học tiếp và Ôn tập cạnh nhau từ md, cao bằng nhau, dùng hết chiều ngang; khóa khác mỗi khóa một dòng
// 2026-12-28: tạo file, trang chủ khi đã đăng nhập: Học tiếp, Ôn tập hôm nay, khóa khác

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronRight, KeyRound, Layers, NotebookPen, PlayCircle } from 'lucide-react';
import { apiClient, isEndpointUnavailableError } from '@/api/client';
import { AssignmentsToDo } from '@/components/AssignmentsToDo';
import { Cat } from '@/components/Cat';
import { CourseCards } from '@/components/CourseCards';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Card, ProgressBar, buttonClass } from '@/components/ui/primitives';
import { deviceTime, useReloadAt } from '@/lib/assignments';
import { canOpenLessons, findNextLesson, isFinished, readLastCourseId } from '@/lib/courseProgress';
import { useMistakesSummary } from '@/lib/mistakes';
import { useReviewSources } from '@/lib/reviewSources';
import type { CourseSummary, User } from '@/types/api';

/** The course to go on with: the one open last, or else the first enrolled one that is not finished. */
function pickCourse(user: User, courses: CourseSummary[]): CourseSummary | undefined {
  const lastId = readLastCourseId(user.id);
  const unfinished = courses.filter((course) => course.lessonCount > 0 && !isFinished(course));
  return (
    unfinished.find((course) => course.id === lastId && canOpenLessons(user, course)) ??
    unfinished.find((course) => course.isEnrolled)
  );
}

function ContinueCard({ course }: { course: CourseSummary }) {
  // The list of courses has no lessons.
  const query = useQuery({
    queryKey: ['course', course.slug],
    queryFn: () => apiClient.getCourseBySlug(course.slug),
  });
  const detail = shownData(query);
  const lesson = detail && findNextLesson(detail);
  const chapter = lesson && detail.chapters.find((ch) => ch.lessons.includes(lesson));
  const position = lesson && detail.chapters.flatMap((ch) => ch.lessons).indexOf(lesson) + 1;
  const { completedLessons, lessonCount, progressPercent } = detail ?? course;

  return (
    <Card className="flex flex-1 items-center gap-6 bg-accent-soft p-5 sm:p-6 xl:p-8">
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <h2 className="min-w-0 break-words font-semibold">{course.title}</h2>
          <PrivateBadge course={course} />
        </div>
        {lesson && (
          <div>
            <p className="break-words text-xl font-bold text-ink xl:text-2xl">{lesson.title}</p>
            <p className="mt-1 break-words text-sm text-ink-soft">
              {chapter?.title} · Bài {position}/{lessonCount}
            </p>
          </div>
        )}
        <div className="max-w-md space-y-1">
          <p className="flex justify-between text-xs text-ink-soft">
            <span>
              Đã học {completedLessons}/{lessonCount} bài
            </span>
            <span className="font-semibold">{progressPercent}%</span>
          </p>
          <ProgressBar value={progressPercent} className="bg-surface" />
        </div>
        <QueryStatus query={query} loading="Đang tìm bài tiếp theo..." fallback="Không tải được bài tiếp theo." />
        {/* Without the lesson, the course page is the next best place. */}
        <Link
          to={lesson ? `/lessons/${lesson.id}` : `/courses/${course.slug}`}
          className={buttonClass('primary', 'lg', 'w-full sm:w-auto')}
        >
          <PlayCircle aria-hidden="true" className="h-4 w-4" />
          {lesson ? 'Học tiếp' : 'Mở khóa học'}
        </Link>
      </div>
      {/* Between `md` and `xl` the reviews stand next to it, and the text needs the room. */}
      <Cat className="hidden h-36 w-36 shrink-0 sm:block md:hidden xl:block" />
    </Card>
  );
}

/** Shown when there is no course to go on with. */
function ChooseCourseCard({ courses }: { courses: CourseSummary[] }) {
  const enrolled = courses.filter((course) => course.isEnrolled);
  const isAllDone = enrolled.length > 0 && enrolled.every(isFinished);
  return (
    <Card className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <Cat pose={isAllDone ? 'happy' : 'normal'} />
      <h2 className="text-lg font-bold text-ink">
        {isAllDone
          ? 'Bạn đã học xong mọi khóa đã đăng ký!'
          : enrolled.length > 0
            ? 'Khóa học của bạn đang cập nhật bài giảng'
            : 'Bạn chưa vào khóa học nào'}
      </h2>
      <p className="text-sm text-ink-soft">
        {courses.length === 0
          ? 'Chưa có khóa học nào được xuất bản.'
          : enrolled.length > 0
            ? 'Bạn có thể chọn thêm một khóa khác.'
            : 'Chọn một khóa để bắt đầu. Có mã mời thì vào được khóa riêng tư.'}
      </p>
      <Link to="/courses" className={buttonClass('primary', 'lg')}>
        Khám phá khóa học
      </Link>
    </Card>
  );
}

function ReviewToday({ user }: { user: User }) {
  const { lists, courses } = useReviewSources(user.id);
  // An older API does not have this yet: it has no such cards either.
  const hasCourses = !isEndpointUnavailableError(courses.error);
  const shownLists = shownData(lists);
  const shownCourses = hasCourses ? shownData(courses) : [];
  const sources = [
    ...(shownLists ?? []).map((list) => ({ id: list.id, name: list.name, dueCount: list.dueCount })),
    ...(shownCourses ?? []).map((course) => ({ id: course.courseId, name: course.title, dueCount: course.dueCount })),
  ].filter((source) => source.dueCount > 0);
  // Without one of the two it would be too low.
  const total = shownLists && shownCourses ? sources.reduce((sum, source) => sum + source.dueCount, 0) : null;

  return (
    <Card className="flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold text-ink">
        <Layers aria-hidden="true" className="h-5 w-5 text-accent-text" />
        Ôn tập hôm nay
      </h2>
      {total === 0 && <p className="text-sm text-ink-soft">Hôm nay không có thẻ nào đến hạn.</p>}
      {total !== null && total > 0 && <p className="text-3xl font-extrabold text-accent-text">{total} thẻ</p>}
      {sources.length > 0 && (
        <ul className="divide-y divide-line text-sm text-ink-soft">
          {sources.map((source) => (
            <li key={source.id} className="flex items-start justify-between gap-3 py-2">
              <span className="min-w-0 break-words">{source.name}</span>
              <span className="shrink-0 font-semibold text-ink">{source.dueCount} thẻ</span>
            </li>
          ))}
        </ul>
      )}
      <QueryStatus query={lists} loading="Đang tải thẻ ôn..." fallback="Không tải được bộ từ." />
      {hasCourses && !(lists.isPending && courses.isPending) && (
        <QueryStatus query={courses} loading="Đang tải thẻ ôn..." fallback="Không tải được từ trong khóa học." />
      )}
      <Link to="/review" className={buttonClass(sources.length > 0 ? 'primary' : 'outline', 'lg', 'mt-auto')}>
        {sources.length > 0 ? 'Ôn ngay' : 'Mở trang Ôn tập'}
      </Link>
    </Card>
  );
}

/** Nothing at all when no question is due, while loading, or with an older API: the menu leads to the book as well. */
function MistakesToDo() {
  const query = useMistakesSummary();
  const summary = shownData(query);
  useReloadAt(query, summary?.nextDueAt ? [deviceTime(summary.nextDueAt, summary, query.dataUpdatedAt)] : []);
  if (!summary?.dueCount) return null;
  return (
    <Link
      to="/mistakes"
      className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2 font-medium text-ink hover:bg-raised"
    >
      <NotebookPen aria-hidden="true" className="h-5 w-5 shrink-0 text-accent-text" />
      <span className="min-w-0 flex-1">Bạn có {summary.dueCount} câu sai cần làm lại</span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
    </Link>
  );
}

/** Home page of a logged in user. Its parts load on their own: when one fails, the others still show. */
export function LearnerHome({ user }: { user: User }) {
  const query = useQuery({ queryKey: ['courses'], queryFn: () => apiClient.getCourses() });
  const courses = shownData(query);
  const current = courses && pickCourse(user, courses);
  const others = courses?.filter((course) => course.isEnrolled && course.id !== current?.id) ?? [];

  return (
    <div className="w-full max-w-[95rem] space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="break-words text-2xl font-bold text-ink">Chào {user.displayName}</h1>

      <AssignmentsToDo />
      <MistakesToDo />

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <QueryStatus query={query} loading="Đang tải danh sách khóa học..." fallback="Không tải được danh sách khóa học." />
          {courses && (current ? <ContinueCard key={current.id} course={current} /> : <ChooseCourseCard courses={courses} />)}
        </div>
        <ReviewToday user={user} />
      </div>

      {others.length > 0 && (
        <section aria-labelledby="other-courses-heading" className="space-y-3">
          <h2 id="other-courses-heading" className="text-lg font-bold text-ink">
            Khóa khác của bạn
          </h2>
          <CourseCards courses={others} heading="h3" />
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link to="/courses" className={buttonClass('outline', 'lg')}>
          <BookOpen aria-hidden="true" className="h-4 w-4" />
          Danh sách khóa học
        </Link>
        <Link to="/join" className={buttonClass('outline', 'lg')}>
          <KeyRound aria-hidden="true" className="h-4 w-4" />
          Nhập mã mời
        </Link>
      </div>
    </div>
  );
}
