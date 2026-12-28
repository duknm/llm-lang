// LỊCH SỬ THAY ĐỔI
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
 * - Thanh điều hướng nhanh ở đầu trang + thẻ chuyển Bài trước / Bài tiếp theo ở cuối bài (hỗ trợ phím tắt Alt + ←/→).
 * - Tự động đánh dấu hoàn thành bài hiện tại khi người học bấm "Hoàn thành & Qua bài tiếp theo".
 * - Bài có quiz chỉ xong khi đạt quiz: các nút hoàn thành cuộn tới quiz thay vì gọi API.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lock,
  Sparkles,
} from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { LessonReviewPanel } from '@/components/LessonReviewPanel';
import { LessonWordTable } from '@/components/LessonWordTable';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { QuizSection } from '@/components/QuizSection';
import { StatusText } from '@/components/StatusText';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { cn, getYoutubeEmbedUrl } from '@/lib/utils';

export function LessonPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);
  const quizHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setCompletionNotice(null);
  }, [id]);

  const { data: lesson, isPending, error, refetch } = useQuery({
    queryKey: ['lesson', id],
    queryFn: () => apiClient.getLesson(id),
    enabled: Boolean(id),
  });

  const { data: course } = useQuery({
    queryKey: ['course', lesson?.courseSlug],
    queryFn: () => apiClient.getCourseBySlug(lesson!.courseSlug),
    enabled: Boolean(lesson?.courseSlug),
  });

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

  const showCompletionError = (err: unknown, fallback: string) => {
    setCompletionNotice(err instanceof Error ? err.message : fallback);
    // The author has just added a quiz to this lesson: load it.
    if (err instanceof ApiError && err.status === 409) {
      queryClient.invalidateQueries({ queryKey: ['lesson', id] });
    }
  };

  const completeMutation = useMutation({
    mutationFn: () => apiClient.completeLesson(id),
    onSuccess: () => {
      invalidateCourseProgress();
      setCompletionNotice(null);
    },
    onError: (err) => showCompletionError(err, 'Không thể cập nhật tiến độ bài học.'),
  });

  const completeAndAdvanceMutation = useMutation({
    mutationFn: async (nextId: string): Promise<string> => {
      if (!lesson?.isCompleted) {
        await apiClient.completeLesson(id);
      }
      return nextId;
    },
    onSuccess: (nextId) => {
      invalidateCourseProgress();
      navigate(`/lessons/${nextId}`);
    },
    onError: (err) => showCompletionError(err, 'Không thể chuyển sang bài tiếp theo.'),
  });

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
          else completeAndAdvanceMutation.mutate(lesson.nextLessonId);
        } else {
          navigate(`/lessons/${lesson.nextLessonId}`);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lesson, needsQuiz, course?.sequentialLock, navigate, completeAndAdvanceMutation]);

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
  const handleGoNext = () => {
    if (!lesson.nextLessonId) return;
    if (needsQuiz) return goToQuiz();
    if (!lesson.isCompleted) {
      completeAndAdvanceMutation.mutate(lesson.nextLessonId);
    } else {
      navigate(`/lessons/${lesson.nextLessonId}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4">
      {/* Top Course Context & Quick Prev/Next Strip */}
      <Card className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <Link
            to={`/courses/${lesson.courseSlug}`}
            className="inline-flex items-center gap-1.5 font-semibold text-accent-text hover:underline"
          >
            <BookOpen className="w-4 h-4" />
            {lesson.courseTitle}
          </Link>
          <span className="text-ink-muted">/</span>
          <span className="text-ink-soft font-medium">{lesson.chapterTitle}</span>
          {lesson.lessonPosition && lesson.totalCourseLessons && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-raised text-ink-soft">
              Bài {lesson.lessonPosition}/{lesson.totalCourseLessons}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!lesson.prevLessonId}
            title={
              lesson.prevLessonTitle
                ? `Bài trước: ${lesson.prevLessonTitle} (Alt + ←)`
                : 'Đây là bài đầu tiên của khóa học'
            }
            onClick={() => lesson.prevLessonId && navigate(`/lessons/${lesson.prevLessonId}`)}
          >
            <ChevronLeft className="w-4 h-4" />
            Bài trước
          </Button>

          {lesson.nextLessonId ? (
            <Button
              variant={lesson.isCompleted ? 'primary' : 'success'}
              size="sm"
              disabled={completeAndAdvanceMutation.isPending}
              title={
                lesson.nextLessonTitle
                  ? `Tiếp theo: ${lesson.nextLessonTitle} (Alt + →)`
                  : 'Bài tiếp theo'
              }
              onClick={handleGoNext}
            >
              {lesson.isCompleted ? 'Bài tiếp theo' : needsQuiz ? 'Làm quiz để qua bài' : 'Hoàn thành & Qua bài tiếp'}
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <Link to={`/courses/${lesson.courseSlug}`}>
              <Button variant="secondary" size="sm">
                Tổng quan khóa
              </Button>
            </Link>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Sidebar Curriculum */}
        <aside className="min-w-0 space-y-4 lg:col-span-4 xl:col-span-3">
          <Card className="scroll-p-2 p-4 space-y-3 lg:sticky lg:top-[calc(5rem+var(--notice-height))] lg:max-h-[calc(100vh-6rem-var(--notice-height))] lg:overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Mục lục khóa học
              </span>
              <Link
                to={`/courses/${lesson.courseSlug}`}
                className="text-xs font-semibold text-accent-text hover:underline"
              >
                Chi tiết
              </Link>
            </div>

            {course && (
              <div className="space-y-1 pb-2 border-b border-line">
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>
                    Đã học {course.completedLessons}/{course.lessonCount} bài
                  </span>
                  <span className="font-semibold text-accent-text">
                    {course.progressPercent}%
                  </span>
                </div>
                <ProgressBar value={course.progressPercent} />
              </div>
            )}

            <div className="space-y-3">
              {course?.chapters.map((ch) => (
                <div key={ch.id} className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-ink-muted px-2">
                    {ch.title}
                  </div>
                  {ch.lessons.map((item) => {
                    const active = item.id === lesson.id;
                    if (item.isLocked && !active) {
                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink-muted cursor-not-allowed"
                          title="Hoàn thành bài trước để mở bài này"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span className="line-clamp-2">{item.title}</span>
                        </div>
                      );
                    }
                    return (
                      <Link
                        key={item.id}
                        to={`/lessons/${item.id}`}
                        className={cn(
                          'flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors',
                          active
                            ? 'bg-accent-soft text-accent-text font-semibold'
                            : 'text-ink-soft hover:bg-raised'
                        )}
                      >
                        {item.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-ink-muted shrink-0" />
                        )}
                        <span className="line-clamp-2">{item.title}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>
        </aside>

        {/* Main Lesson Content */}
        <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-line">
              <div>
                <div className="text-xs font-medium text-ink-muted">{lesson.chapterTitle}</div>
                <h1 className="text-2xl font-bold text-ink mt-1">{lesson.title}</h1>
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
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate()}
                >
                  <CheckCircle2 className="w-4 h-4 text-success" />
                  {completeMutation.isPending ? 'Đang lưu...' : 'Đánh dấu đã học'}
                </Button>
              )}
            </div>

            {completionNotice && (
              <StatusText
                tone="warning"
                role="status"
                className="rounded-xl border border-warning-line bg-warning-soft px-4 py-3"
              >
                {completionNotice}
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

            {/* Rich Bottom Prev / Next Lesson Cards */}
            <div className="pt-6 border-t border-line grid sm:grid-cols-2 gap-4">
              {lesson.prevLessonId ? (
                <button
                  type="button"
                  onClick={() => navigate(`/lessons/${lesson.prevLessonId}`)}
                  className="text-left p-4 rounded-xl border border-line hover:border-accent-text bg-raised transition-colors group"
                >
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted group-hover:text-accent-text">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Quay về bài học trước
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink line-clamp-1">
                    {lesson.prevLessonTitle || 'Bài học trước'}
                  </div>
                </button>
              ) : (
                <Link
                  to={`/courses/${lesson.courseSlug}`}
                  className="text-left p-4 rounded-xl border border-line hover:border-line-strong bg-raised transition-colors"
                >
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Mục lục khóa học
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink line-clamp-1">
                    {lesson.courseTitle}
                  </div>
                </Link>
              )}

              {lesson.nextLessonId ? (
                <button
                  type="button"
                  disabled={completeAndAdvanceMutation.isPending}
                  onClick={handleGoNext}
                  className="text-right p-4 rounded-xl border-2 border-accent hover:border-accent-text bg-accent-soft transition-colors group"
                >
                  <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-accent-text">
                    {lesson.isCompleted
                      ? 'Tiếp tục bài học tiếp theo'
                      : needsQuiz
                      ? 'Làm quiz để hoàn thành bài này'
                      : 'Hoàn thành bài này & Qua bài tiếp theo'}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink line-clamp-1">
                    {lesson.nextLessonTitle || 'Bài học tiếp theo'}
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const goToCourse = () => navigate(`/courses/${lesson.courseSlug}`);
                    if (lesson.isCompleted) goToCourse();
                    else if (needsQuiz) goToQuiz();
                    else completeMutation.mutate(undefined, { onSuccess: goToCourse });
                  }}
                  className="text-right p-4 rounded-xl border-2 border-success-line hover:border-success bg-success-soft transition-colors"
                >
                  <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-success">
                    <Sparkles className="w-3.5 h-3.5" />
                    {lesson.isCompleted
                      ? 'Đã ở bài cuối khóa'
                      : needsQuiz
                      ? 'Làm quiz để hoàn thành bài cuối cùng'
                      : 'Hoàn thành bài cuối cùng'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink">
                    Về trang tổng quan khóa học →
                  </div>
                </button>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
