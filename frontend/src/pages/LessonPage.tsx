/**
 * Trang học bài giảng chi tiết trong khóa học (F2, F7, F12):
 * - Hiển thị nội dung Markdown (hỗ trợ GFM + nút Copy code), video bài giảng YouTube nhúng và bài tập gắn kèm.
 * - Thanh điều hướng nhanh ở đầu trang + thẻ chuyển Bài trước / Bài tiếp theo ở cuối bài (hỗ trợ phím tắt Alt + ←/→).
 * - Tự động đánh dấu hoàn thành bài hiện tại khi người học bấm "Hoàn thành & Qua bài tiếp theo".
 */
import { useEffect, useState } from 'react';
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
  Code2,
  ExternalLink,
  Lock,
  Sparkles,
} from 'lucide-react';
import { apiClient } from '@/api/client';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';
import { cn, getYoutubeEmbedUrl } from '@/lib/utils';

export function LessonPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);

  useEffect(() => {
    setCompletionNotice(null);
  }, [id]);

  const { data: lesson, isLoading, error } = useQuery({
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

  const completeMutation = useMutation({
    mutationFn: () => apiClient.completeLesson(id),
    onSuccess: (res) => {
      invalidateCourseProgress();
      if (!res.completed) {
        setCompletionNotice('Bài học này có bài tập đính kèm. Hãy nộp bài tập đạt AC để hoàn thành bài học.');
      } else {
        setCompletionNotice(null);
      }
    },
    onError: (err) => {
      setCompletionNotice(err instanceof Error ? err.message : 'Không thể cập nhật tiến độ bài học.');
    },
  });

  const completeAndAdvanceMutation = useMutation({
    mutationFn: async (nextId: string): Promise<{ nextId: string; blockedByProblem: boolean }> => {
      if (!lesson?.isCompleted) {
        const res = await apiClient.completeLesson(id);
        if (!res.completed) {
          const isSequential =
            course?.sequentialLock ??
            (lesson?.courseSlug
              ? (await apiClient.getCourseBySlug(lesson.courseSlug)).sequentialLock
              : false);
          if (isSequential) {
            return { nextId, blockedByProblem: true };
          }
        }
      }
      return { nextId, blockedByProblem: false };
    },
    onSuccess: ({ nextId, blockedByProblem }) => {
      invalidateCourseProgress();
      if (blockedByProblem) {
        setCompletionNotice('Cần nộp bài tập đính kèm đạt AC trước khi mở khóa bài học tiếp theo.');
        return;
      }
      navigate(`/lessons/${nextId}`);
    },
    onError: (err) => {
      setCompletionNotice(err instanceof Error ? err.message : 'Không thể chuyển sang bài tiếp theo.');
    },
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
          completeAndAdvanceMutation.mutate(lesson.nextLessonId);
        } else {
          navigate(`/lessons/${lesson.nextLessonId}`);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lesson, course?.sequentialLock, navigate, completeAndAdvanceMutation]);

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải nội dung bài học...</div>;
  }

  if (error || !lesson) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Không thể mở bài học</h2>
        <p className="text-sm text-slate-500">
          {error instanceof Error ? error.message : 'Bài học không tồn tại.'}
        </p>
        <Link to="/courses">
          <Button variant="outline">Quay lại khóa học</Button>
        </Link>
      </div>
    );
  }

  const embedUrl = getYoutubeEmbedUrl(lesson.videoUrl);
  const handleGoNext = () => {
    if (!lesson.nextLessonId) return;
    if (!lesson.isCompleted) {
      completeAndAdvanceMutation.mutate(lesson.nextLessonId);
    } else {
      navigate(`/lessons/${lesson.nextLessonId}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4">
      {/* Top Course Context & Quick Prev/Next Strip */}
      <Card className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/95">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <Link
            to={`/courses/${lesson.courseSlug}`}
            className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <BookOpen className="w-4 h-4" />
            {lesson.courseTitle}
          </Link>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-slate-600 dark:text-slate-300 font-medium">{lesson.chapterTitle}</span>
          {lesson.lessonPosition && lesson.totalCourseLessons && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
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
              {lesson.isCompleted ? 'Bài tiếp theo' : 'Hoàn thành & Qua bài tiếp'}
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
          <Card className="p-4 space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Mục lục khóa học
              </span>
              <Link
                to={`/courses/${lesson.courseSlug}`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Chi tiết
              </Link>
            </div>

            {course && (
              <div className="space-y-1 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>
                    Đã học {course.completedLessons}/{course.lessonCount} bài
                  </span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {course.progressPercent}%
                  </span>
                </div>
                <ProgressBar value={course.progressPercent} />
              </div>
            )}

            <div className="space-y-3">
              {course?.chapters.map((ch) => (
                <div key={ch.id} className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2">
                    {ch.title}
                  </div>
                  {ch.lessons.map((item) => {
                    const active = item.id === lesson.id;
                    if (item.isLocked && !active) {
                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-400 dark:text-slate-600 cursor-not-allowed"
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
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        )}
                      >
                        {item.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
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
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-medium text-slate-500">{lesson.chapterTitle}</div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{lesson.title}</h1>
              </div>

              {lesson.isCompleted ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                  <CheckCircle2 className="w-4 h-4" />
                  Đã hoàn thành bài học
                </span>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate()}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  {completeMutation.isPending ? 'Đang lưu...' : 'Đánh dấu đã học'}
                </Button>
              )}
            </div>

            {completionNotice && (
              <div
                role="status"
                className="px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-xs sm:text-sm text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{completionNotice}</span>
                {lesson.problemCode && (
                  <Link
                    to={`/problems/${lesson.problemCode}?lesson=${lesson.id}`}
                    className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline shrink-0"
                  >
                    Làm bài {lesson.problemCode} →
                  </Link>
                )}
              </div>
            )}

            {embedUrl && (
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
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

            {/* Attached Problem Card */}
            {lesson.problemCode && (
              <div className="mt-6 p-5 rounded-xl border-2 border-indigo-200 dark:border-indigo-900/80 bg-indigo-50/50 dark:bg-indigo-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <Code2 className="w-4 h-4" />
                    Bài tập thực hành đính kèm
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    [{lesson.problemCode}] {lesson.problemTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Nộp code đạt kết quả <b>AC</b> sẽ tự động đánh dấu hoàn thành bài học này và cho phép chuyển thẳng
                    sang bài tiếp theo!
                  </p>
                </div>

                <Link to={`/problems/${lesson.problemCode}?lesson=${lesson.id}`} className="shrink-0">
                  <Button size="lg">
                    Mở trình soạn code
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            )}

            {/* Rich Bottom Prev / Next Lesson Cards */}
            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-2 gap-4">
              {lesson.prevLessonId ? (
                <button
                  type="button"
                  onClick={() => navigate(`/lessons/${lesson.prevLessonId}`)}
                  className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/60 dark:bg-slate-950/60 transition-all group"
                >
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Quay về bài học trước
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {lesson.prevLessonTitle || 'Bài học trước'}
                  </div>
                </button>
              ) : (
                <Link
                  to={`/courses/${lesson.courseSlug}`}
                  className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 bg-slate-50/40 dark:bg-slate-950/40 transition-all"
                >
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Mục lục khóa học
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {lesson.courseTitle}
                  </div>
                </Link>
              )}

              {lesson.nextLessonId ? (
                <button
                  type="button"
                  disabled={completeAndAdvanceMutation.isPending}
                  onClick={handleGoNext}
                  className="text-right p-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 hover:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 transition-all group"
                >
                  <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {lesson.isCompleted
                      ? 'Tiếp tục bài học tiếp theo'
                      : 'Hoàn thành bài này & Qua bài tiếp theo'}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {lesson.nextLessonTitle || 'Bài học tiếp theo'}
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    if (!lesson.isCompleted) {
                      await completeMutation.mutateAsync();
                    }
                    navigate(`/courses/${lesson.courseSlug}`);
                  }}
                  className="text-right p-4 rounded-xl border-2 border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 transition-all"
                >
                  <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    {lesson.isCompleted ? 'Đã ở bài cuối khóa' : 'Hoàn thành bài cuối cùng'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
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
