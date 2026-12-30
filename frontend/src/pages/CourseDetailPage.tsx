// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm lối vào Bài tập của khóa
// 2026-12-29: phần giới thiệu dài cuộn được bằng bàn phím
// 2026-12-29: chương bên trái, bài của chương đang chọn bên phải (?chapter=); đầu trang gọn, phần giới thiệu gập được
// 2026-12-28: mục lục gập theo chương (CourseOutline); nút học tiếp kèm tên bài nằm ngay dưới tên khóa
// 2026-12-25: thêm nhãn Riêng tư; đăng ký xong làm mới mọi cache của khóa học
// 2026-12-24: lỗi đăng ký khóa có icon
// 2026-12-24: màu theo vai trò; nhãn bản nháp có icon; câu báo không đăng ký được dễ hiểu hơn
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem; chỉ ghi không tìm thấy khóa học khi 404; thêm nút Tải lại
// 2026-12-23: chưa kiểm tra xong phiên thì khóa nút đăng nhập để đăng ký học
// 2026-12-23: hiện ngôn ngữ và nhãn kỳ thi của khóa học
// 2026-12-18: gỡ link và nút làm bài tập trong danh sách bài học

import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  EyeOff,
  Lock,
  PlayCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiClient, getUserErrorMessage, isAccessLost, isEndpointUnavailableError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { ChapterList } from '@/components/ChapterList';
import { CourseLabels } from '@/components/CourseLabels';
import { EmptyCard } from '@/components/EmptyCard';
import { LessonRow } from '@/components/LessonRow';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { SplitView } from '@/components/SplitView';
import { StatusText } from '@/components/StatusText';
import { Button, ProgressBar, buttonClass } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { isToDo, useMyAssignments } from '@/lib/assignments';
import { canOpenLessons, findNextLesson, isFinished } from '@/lib/courseProgress';
import { cn } from '@/lib/utils';

/** The chapter on screen is in the address: `?chapter=`. Without it, the one to go on with. */
export function CourseDetailPage() {
  const { slug = '' } = useParams();
  const { pathname, search } = useLocation();
  const [params] = useSearchParams();
  const { user, isLoading: isSessionLoading, sessionError } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['course', slug],
    queryFn: () => apiClient.getCourseBySlug(slug),
    enabled: Boolean(slug),
  });
  const course = shownData(query);

  const enrollMutation = useMutation({
    mutationFn: () => apiClient.enrollCourse(slug),
    onSuccess: () => void refreshCourseData(queryClient),
  });

  // Whatever happens to it, the course stays as it is.
  const assignmentsQuery = useMyAssignments(Boolean(user && course?.isEnrolled));
  const assignments = shownData(assignmentsQuery)?.filter(({ courseId }) => courseId === course?.id) ?? [];
  const toDoCount = assignments.filter(isToDo).length;

  if (query.isPending) {
    return <div className="py-16 text-center text-sm text-ink-muted">Đang tải thông tin khóa học...</div>;
  }

  if (!course) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-ink">
          {isEndpointUnavailableError(query.error) ? 'Không tìm thấy khóa học' : 'Không mở được khóa học'}
        </h2>
        <p role="alert" className="text-sm text-ink-muted">
          {getUserErrorMessage(query.error, 'Không tải được khóa học.')}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {!isAccessLost(query.error) && (
            <Button onClick={() => void query.refetch()}>Tải lại</Button>
          )}
          <Link to="/courses" className={buttonClass('outline')}>
            Quay lại danh sách khóa học
          </Link>
        </div>
      </div>
    );
  }

  const { chapters } = course;
  const firstLesson = chapters.flatMap((ch) => ch.lessons)[0];
  const isCourseFinished = isFinished(course);
  const canAccessLessons = canOpenLessons(user, course);
  const nextLesson = canAccessLessons ? findNextLesson(course) : undefined;
  const targetLesson = nextLesson ?? firstLesson;
  const noAccessReason = canAccessLessons ? null : user ? 'Cần đăng ký' : 'Đăng nhập để học';

  const nextChapter = nextLesson && chapters.find((ch) => ch.lessons.includes(nextLesson));
  const chapterId = params.get('chapter');
  const chapter = chapterId ? chapters.find((ch) => ch.id === chapterId) : (nextChapter ?? chapters[0]);
  /** On a phone a chapter that was chosen takes the place of the list, and of what is less needed above it. */
  const isChapterChosen = chapterId !== null && chapters.length > 0;

  return (
    <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
      <div className="shrink-0 px-4 pt-3 empty:hidden sm:px-6">
        <QueryStatus query={query} loading="" fallback="Không tải được khóa học." />
      </div>

      <header className="shrink-0 space-y-3 border-b border-line px-4 pb-4 pt-2 sm:px-6 md:pb-3">
        <div className="grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="min-w-0 space-y-1">
            <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', isChapterChosen && 'hidden md:flex')}>
              <Link
                to="/courses"
                className="mr-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink md:min-h-9"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Tất cả khóa học
              </Link>
              <CourseLabels course={course} />
              {course.status === 'Draft' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning">
                  <EyeOff aria-hidden="true" className="h-3 w-3 shrink-0" /> Bản nháp (Chỉ Tác giả / Admin thấy)
                </span>
              )}
              {course.sequentialLock && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-raised px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
                  <Lock aria-hidden="true" className="h-3 w-3 shrink-0" /> Mở khóa tuần tự
                </span>
              )}
              <span className="text-xs text-ink-muted">Tác giả: {course.ownerName}</span>
            </div>
            <h1 className="break-words text-2xl font-extrabold text-ink">{course.title}</h1>
            {course.isEnrolled && assignments.length > 0 && (
              <Link to={`/courses/${course.slug}/assignments`} className={buttonClass('outline', 'md', 'h-auto min-h-11 py-1.5 md:min-h-9')}>
                <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>
                  Bài tập ({assignments.length})
                  {toDoCount > 0 && <strong className="text-warning"> · {toDoCount} cần nộp</strong>}
                </span>
              </Link>
            )}
          </div>

          <div className="grid gap-3 md:w-72 lg:w-auto lg:grid-cols-[13rem_18rem] lg:items-center lg:gap-6">
            <div className="space-y-1.5">
              <p className="flex justify-between gap-2 text-xs text-ink-soft">
                <span>
                  Đã học {course.completedLessons}/{course.lessonCount} bài
                </span>
                <span className="font-semibold text-ink">{course.progressPercent}%</span>
              </p>
              <ProgressBar value={course.progressPercent} />
              {isCourseFinished ? (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                  <Sparkles aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> Đã hoàn thành 100% khóa học!
                </p>
              ) : (
                course.isEnrolled && (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                    <UserCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> Đã đăng ký khóa học
                  </p>
                )
              )}
            </div>

            {!user ? (
              <Button
                size="lg"
                disabled={isSessionLoading || sessionError !== null}
                onClick={() => navigate('/login', { state: { from: pathname + search } })}
              >
                <UserCheck aria-hidden="true" className="h-4 w-4" />
                Đăng nhập để đăng ký học
              </Button>
            ) : !canAccessLessons ? (
              <div className="space-y-1.5">
                <Button className="w-full" size="lg" disabled={enrollMutation.isPending} onClick={() => enrollMutation.mutate()}>
                  <UserCheck aria-hidden="true" className="h-4 w-4" />
                  {enrollMutation.isPending ? 'Đang đăng ký...' : 'Đăng ký khóa học'}
                </Button>
                {enrollMutation.error && (
                  <StatusText tone="danger" role="alert" className="text-xs">
                    {getUserErrorMessage(
                      enrollMutation.error,
                      'Không thể đăng ký khóa học.',
                      'Không tìm thấy khóa học này, có thể khóa đã bị gỡ.'
                    )}
                  </StatusText>
                )}
                <p className="text-center text-xs text-ink-muted">
                  Đăng ký miễn phí để mở toàn bộ bài giảng và theo dõi tiến độ.
                </p>
              </div>
            ) : targetLesson ? (
              <Link to={`/lessons/${targetLesson.id}`} className={buttonClass('primary', 'lg', 'h-auto min-h-11 py-2')}>
                <PlayCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">
                  {isCourseFinished
                    ? 'Ôn tập lại từ bài đầu'
                    : `${course.completedLessons > 0 ? 'Học tiếp' : 'Bắt đầu học'}: ${targetLesson.title}`}
                </span>
              </Link>
            ) : (
              <p className="text-sm text-ink-muted">Khóa học đang cập nhật bài giảng</p>
            )}
          </div>
        </div>

        {/* Open for someone who still has to decide, out of the way of someone who is learning. */}
        {course.description && (
          <details open={!canAccessLessons} className={cn('group', isChapterChosen && 'hidden md:block')}>
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink md:min-h-8 [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-90" />
              Giới thiệu khóa học
            </summary>
            {/* The lessons below need the rest of the screen. */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Giới thiệu khóa học"
              className="max-w-4xl whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft focus-visible:-outline-offset-2 md:max-h-[20dvh] md:overflow-y-auto"
            >
              {course.description}
            </div>
          </details>
        )}
      </header>

      {chapters.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyCard pose="sleepy">Khóa này chưa có chương nào.</EmptyCard>
        </div>
      ) : (
        <SplitView
          listLabel="Các chương"
          list={
            <ChapterList course={course} shownId={chapter?.id} nextId={nextChapter?.id} hasProgress={canAccessLessons} />
          }
          contentLabel="Bài học của chương"
          contentKey={chapter?.id ?? ''}
          isContentOpen={isChapterChosen}
          content={
            <div className="space-y-3 px-4 py-3 sm:px-6 md:py-5">
              {isChapterChosen && (
                <Link to={{ search: '' }} className={buttonClass('ghost', 'lg', '-ml-3 px-3 md:hidden')}>
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Các chương
                </Link>
              )}
              {chapter ? (
                <>
                  <h2 className="break-words text-xl font-bold text-ink">{chapter.title}</h2>
                  {chapter.lessons.length === 0 && (
                    <p className="text-sm text-ink-muted">Chương này chưa có bài học nào.</p>
                  )}
                  <ul className="max-w-4xl space-y-1">
                    {chapter.lessons.map((lesson) => (
                      <li key={lesson.id}>
                        <LessonRow
                          lesson={lesson}
                          lockReason={noAccessReason ?? (lesson.isLocked ? 'Xong bài trước để mở' : null)}
                          isNext={lesson === nextLesson}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <StatusText tone="warning" role="status">
                  Không tìm thấy chương này trong khóa. Có thể đã bị xóa.
                </StatusText>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
