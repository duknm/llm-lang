// LỊCH SỬ THAY ĐỔI
// 2026-12-28: mục lục dưới lg mở bằng cửa sổ trượt; một cụm Trước / Mục lục / nút chính thay cho thanh đầu trang và hai thẻ cuối bài; nhớ khóa mở gần nhất
// 2026-12-28: quiz nhận người dùng để lưu nháp bài làm tính giờ
// 2026-12-26: bảng từ theo dạng chữ chọn trong hồ sơ
// 2026-12-24: thêm khung đưa từ của bài vào Ôn tập
// 2026-12-24: khung mục lục chừa chỗ cho viền focus
// 2026-12-24: màu theo vai trò, thông báo có icon
// 2026-12-24: thêm nút Tải lại khi lần tải đầu bị lỗi
// 2026-12-23: mục lục nằm dưới dòng báo chờ (--notice-height)
// 2026-12-23: hiện bảng từ của bài giữa nội dung và quiz
// 2026-12-23: tải lại nền bị lỗi mạng hoặc 5xx thì giữ nguyên trang
// 2026-12-23: thêm quiz cuối bài; bài có quiz chưa đạt thì mọi nút hoàn thành dẫn tới quiz
// 2026-12-18: gỡ thẻ bài tập đính kèm và nhánh "chưa AC"; bấm hoàn thành luôn ghi tiến độ rồi chuyển bài

/**
 * Trang học bài giảng chi tiết trong khóa học (F2, F7, F12):
 * - Hiển thị nội dung Markdown (hỗ trợ GFM + nút Copy code) và video bài giảng YouTube nhúng.
 * - Mục lục: cột trái từ lg, cửa sổ trượt từ dưới lên ở màn hình nhỏ hơn.
 * - Cụm chuyển bài: dính đáy màn hình dưới lg, nằm cuối bài từ lg (hỗ trợ phím tắt Alt + ←/→).
 * - Bài có quiz chỉ xong khi đạt quiz: nút chính cuộn tới quiz thay vì gọi API.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { BottomBar } from '@/components/BottomBar';
import { CourseOutline } from '@/components/CourseOutline';
import { LessonReviewPanel } from '@/components/LessonReviewPanel';
import { LessonWordTable } from '@/components/LessonWordTable';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizSection } from '@/components/QuizSection';
import { StatusText } from '@/components/StatusText';
import { Button, Card, Modal, ProgressBar, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { saveLastCourseId } from '@/lib/courseProgress';
import { cn, getYoutubeEmbedUrl } from '@/lib/utils';

/** Every lesson starts afresh: no open outline, message or running request of the one before. */
export function LessonPage() {
  const { id = '' } = useParams();
  return <Lesson key={id} id={id} />;
}

function Lesson({ id }: { id: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const quizHeadingRef = useRef<HTMLHeadingElement>(null);
  const advanceErrorRef = useRef<HTMLDivElement>(null);

  const { data: lesson, isPending, error, refetch } = useQuery({
    queryKey: ['lesson', id],
    queryFn: () => apiClient.getLesson(id),
    enabled: Boolean(id),
  });

  const courseQuery = useQuery({
    queryKey: ['course', lesson?.courseSlug],
    queryFn: () => apiClient.getCourseBySlug(lesson!.courseSlug),
    enabled: Boolean(lesson?.courseSlug),
  });
  const course = shownData(courseQuery);

  // For "Học tiếp" on the home page.
  const openCourseId = isAccessLost(error) ? undefined : lesson?.courseId;
  useEffect(() => {
    if (user && openCourseId) saveLastCourseId(user.id, openCourseId);
  }, [user, openCourseId]);

  const invalidateCourseProgress = () => {
    queryClient.invalidateQueries({ queryKey: ['lesson', id] });
    queryClient.invalidateQueries({ queryKey: ['course'] });
    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['my-profile'] });
  };

  const needsQuiz = Boolean(lesson?.quiz && !lesson.isCompleted);
  const goToQuiz = () => {
    quizHeadingRef.current?.scrollIntoView({ block: 'start' });
    quizHeadingRef.current?.focus({ preventScroll: true });
  };

  const completion = {
    mutationFn: () => apiClient.completeLesson(id),
    onSuccess: invalidateCourseProgress,
    onError: (err: Error) => {
      // The author has just added a quiz to this lesson: load it.
      if (err instanceof ApiError && err.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['lesson', id] });
      }
    },
  };
  /** Two of them, so that an error shows next to the button that was pressed. */
  const completeMutation = useMutation(completion);
  const completeAndLeaveMutation = useMutation(completion);
  // Not called any more once the learner has gone somewhere else in the meantime.
  const completeAndGoTo = (path: string) =>
    completeAndLeaveMutation.mutate(undefined, { onSuccess: () => navigate(path) });

  // Alt + → can be pressed far away from the button.
  useEffect(() => {
    if (completeAndLeaveMutation.isError) advanceErrorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [completeAndLeaveMutation.isError]);

  // Keyboard shortcuts: Alt + Left (Previous lesson) / Alt + Right (Next lesson)
  useEffect(() => {
    if (!lesson) return;
    const handler = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowLeft' && lesson.prevLessonId) {
        e.preventDefault();
        navigate(`/lessons/${lesson.prevLessonId}`);
      } else if (e.key === 'ArrowRight' && lesson.nextLessonId) {
        e.preventDefault();
        if (!lesson.isCompleted && course?.sequentialLock) {
          if (needsQuiz) goToQuiz();
          else if (!completeAndLeaveMutation.isPending) completeAndGoTo(`/lessons/${lesson.nextLessonId}`);
        } else {
          navigate(`/lessons/${lesson.nextLessonId}`);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  if (isPending) {
    return <div className="py-16 text-center text-sm text-ink-muted">Đang tải nội dung bài học...</div>;
  }

  // A failed background reload keeps the page and the answers being typed, unless the lesson is no longer accessible.
  if (!lesson || isAccessLost(error)) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-ink">Không thể mở bài học</h2>
        <p role="alert" className="text-sm text-ink-muted">
          {getUserErrorMessage(error, 'Không tải được bài học.')}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {!isAccessLost(error) && (
            <Button onClick={() => void refetch()}>Tải lại</Button>
          )}
          <Link to="/courses">
            <Button variant="outline">Quay lại khóa học</Button>
          </Link>
        </div>
      </div>
    );
  }

  const embedUrl = getYoutubeEmbedUrl(lesson.videoUrl);
  const coursePath = `/courses/${lesson.courseSlug}`;
  const nextPath = lesson.nextLessonId ? `/lessons/${lesson.nextLessonId}` : coursePath;

  const outline = (
    <div className="space-y-3">
      {course && (
        <div className="space-y-1 px-3">
          <div className="flex justify-between text-xs text-ink-muted">
            <span>
              Đã học {course.completedLessons}/{course.lessonCount} bài
            </span>
            <span className="font-semibold text-accent-text">{course.progressPercent}%</span>
          </div>
          <ProgressBar value={course.progressPercent} />
        </div>
      )}
      <QueryStatus query={courseQuery} loading="Đang tải mục lục..." fallback="Không tải được mục lục." />
      {course && (
        <CourseOutline
          chapters={course.chapters}
          openLessonId={lesson.id}
          onNavigate={() => setIsOutlineOpen(false)}
        />
      )}
    </div>
  );

  // The titles only fit below the lesson, not in the bar at the bottom of a phone.
  const barButton = 'h-auto min-h-11 min-w-0 px-3 py-1.5 lg:max-w-[50%] lg:px-5 lg:py-3';
  const lessonTitle = (title: string | null | undefined) =>
    title && <span className="hidden break-words text-xs font-normal lg:block">{title}</span>;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem-var(--notice-height))] max-w-7xl flex-col gap-2 px-4 pt-2 sm:px-6 lg:min-h-0 lg:gap-4 lg:py-6">
      <nav aria-label="Vị trí bài học" className="flex min-w-0 items-center gap-2 text-sm">
        <Link
          to={coursePath}
          className="flex min-h-11 min-w-0 items-center gap-1.5 font-semibold text-accent-text hover:underline"
        >
          <BookOpen aria-hidden="true" className="w-4 h-4 shrink-0" />
          <span className="truncate">{lesson.courseTitle}</span>
        </Link>
        <span aria-hidden="true" className="hidden text-ink-muted sm:inline">/</span>
        <span className="hidden min-w-0 truncate text-ink-soft sm:inline">{lesson.chapterTitle}</span>
        {lesson.lessonPosition && lesson.totalCourseLessons && (
          <span className="ml-auto shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs font-semibold text-ink-soft">
            Bài {lesson.lessonPosition}/{lesson.totalCourseLessons}
          </span>
        )}
      </nav>

      <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
        <aside aria-label="Mục lục khóa học" className="hidden min-w-0 lg:col-span-4 lg:block xl:col-span-3">
          <Card className="scroll-box sticky top-[calc(5rem+var(--notice-height))] max-h-[calc(100dvh-6rem-var(--notice-height))] scroll-p-2 overflow-y-auto px-1 py-4">
            {outline}
          </Card>
        </aside>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8 xl:col-span-9">
          <Card className="p-4 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-line">
              <div className="min-w-0">
                <div className="text-xs font-medium text-ink-muted sm:hidden">{lesson.chapterTitle}</div>
                <h1 className="break-words text-2xl font-bold text-ink">{lesson.title}</h1>
              </div>

              {lesson.isCompleted ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-success-soft text-success border border-success-line">
                  <CheckCircle2 className="w-4 h-4" />
                  Đã hoàn thành bài học
                </span>
              ) : needsQuiz ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 md:h-8"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate()}
                >
                  <CheckCircle2 className="w-4 h-4 text-success" />
                  {completeMutation.isPending ? 'Đang lưu...' : 'Đánh dấu đã học'}
                </Button>
              )}
            </div>

            {completeMutation.error && (
              <StatusText
                tone="warning"
                role="status"
                className="rounded-xl border border-warning-line bg-warning-soft px-4 py-3"
              >
                {completeMutation.error.message}
              </StatusText>
            )}

            {embedUrl && (
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-line bg-black">
                <iframe
                  src={embedUrl}
                  title={lesson.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}

            <MarkdownRenderer content={lesson.contentMarkdown} />

            {lesson.words.length > 0 && (
              <>
                <LessonWordTable
                  key={`words-${lesson.id}`}
                  words={lesson.words}
                  language={lesson.language}
                  wordForm={lesson.language ? user?.wordForms?.[lesson.language.code] : undefined}
                />
                <LessonReviewPanel key={`reviews-${lesson.id}`} lessonId={lesson.id} hasLanguage={lesson.language !== null} />
              </>
            )}

            {lesson.quiz && (
              <QuizSection
                key={lesson.id}
                lessonId={lesson.id}
                userId={user?.id ?? ''}
                summary={lesson.quiz}
                headingRef={quizHeadingRef}
                onLessonChanged={invalidateCourseProgress}
              />
            )}
          </Card>

          <BottomBar className="-mx-4 mt-auto px-3 pt-2 sm:-mx-6 lg:static lg:mx-0 lg:mt-0 lg:border-0 lg:bg-transparent lg:p-0">
            {completeAndLeaveMutation.error && (
              <div ref={advanceErrorRef} className="pb-2">
                <StatusText tone="warning" role="status">
                  {completeAndLeaveMutation.error.message}
                </StatusText>
              </div>
            )}
            <nav aria-label="Chuyển bài" className="flex gap-2 pb-2 lg:justify-between lg:gap-4 lg:pb-0">
              {lesson.prevLessonId ? (
                <Link
                  to={`/lessons/${lesson.prevLessonId}`}
                  title="Bài trước (Alt + ←)"
                  className={buttonClass('outline', 'md', cn(barButton, 'lg:justify-start lg:text-left'))}
                >
                  <ChevronLeft aria-hidden="true" className="w-4 h-4 shrink-0" />
                  <span className="min-w-0">
                    Trước {lessonTitle(lesson.prevLessonTitle)}
                  </span>
                </Link>
              ) : (
                <Button variant="outline" disabled title="Đây là bài đầu tiên của khóa học" className={barButton}>
                  <ChevronLeft aria-hidden="true" className="w-4 h-4 shrink-0" />
                  Trước
                </Button>
              )}
              <Button
                variant="outline"
                aria-haspopup="dialog"
                className={cn(barButton, 'lg:hidden')}
                onClick={() => setIsOutlineOpen(true)}
              >
                <List aria-hidden="true" className="w-4 h-4 shrink-0" />
                Mục lục
              </Button>
              {lesson.isCompleted ? (
                <Link
                  to={nextPath}
                  title={lesson.nextLessonId ? 'Bài tiếp theo (Alt + →)' : undefined}
                  className={buttonClass('primary', 'md', cn(barButton, 'flex-1 lg:flex-none lg:text-right'))}
                >
                  <span className="min-w-0">
                    {lesson.nextLessonId ? 'Bài sau' : 'Về khóa học'} {lessonTitle(lesson.nextLessonTitle)}
                  </span>
                  <ChevronRight aria-hidden="true" className="w-4 h-4 shrink-0" />
                </Link>
              ) : (
                <Button
                  className={cn(barButton, 'flex-1 lg:flex-none lg:text-right')}
                  disabled={completeAndLeaveMutation.isPending}
                  onClick={() => (needsQuiz ? goToQuiz() : completeAndGoTo(nextPath))}
                >
                  <span className="min-w-0">
                    {needsQuiz
                      ? 'Làm quiz'
                      : completeAndLeaveMutation.isPending
                        ? 'Đang lưu...'
                        : lesson.nextLessonId
                          ? 'Đã học, bài sau'
                          : 'Hoàn thành khóa'}{' '}
                    {!needsQuiz && lessonTitle(lesson.nextLessonTitle)}
                  </span>
                  <ChevronRight aria-hidden="true" className="w-4 h-4 shrink-0" />
                </Button>
              )}
            </nav>
          </BottomBar>
        </div>
      </div>

      <Modal
        open={isOutlineOpen}
        onClose={() => setIsOutlineOpen(false)}
        title="Mục lục khóa học"
        maxWidth="max-w-lg"
        isSheet
      >
        {outline}
      </Modal>
    </div>
  );
}
