import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  Code2,
  Lock,
  PlayCircle,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function CourseDetailPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: course, isLoading, error } = useQuery({
    queryKey: ['course', slug],
    queryFn: () => apiClient.getCourseBySlug(slug),
    enabled: Boolean(slug),
  });

  const enrollMutation = useMutation({
    mutationFn: () => apiClient.enrollCourse(slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course', slug] });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
    },
  });

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải thông tin khóa học...</div>;
  }

  if (error || !course) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Không tìm thấy khóa học</h2>
        <p className="text-sm text-slate-500">
          {error instanceof Error ? error.message : 'Khóa học không tồn tại hoặc đang ở trạng thái Nháp.'}
        </p>
        <Link to="/courses">
          <Button variant="outline">Quay lại danh sách khóa học</Button>
        </Link>
      </div>
    );
  }

  const allLessons = course.chapters.flatMap((ch) => ch.lessons);
  const currentTargetLesson = allLessons.find((l) => !l.isCompleted && !l.isLocked);
  const nextLesson = currentTargetLesson || allLessons[0];
  const isCourseFinished = allLessons.length > 0 && course.completedLessons === allLessons.length;
  const canManageCourse = Boolean(user && (user.role === 'Admin' || user.id === course.ownerId));
  const canAccessLessons = Boolean(user && (course.isEnrolled || canManageCourse));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        to="/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        Tất cả khóa học
      </Link>

      {/* Course Header */}
      <Card className="p-6 sm:p-8 bg-gradient-to-br from-white to-indigo-50/40 dark:from-slate-900 dark:to-indigo-950/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex-1 min-w-0 space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {course.level === 'Beginner' ? 'Cơ bản' : course.level === 'Intermediate' ? 'Trung cấp' : 'Nâng cao'}
              </span>
              {course.status === 'Draft' && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  Bản nháp (Chỉ Tác giả / Admin thấy)
                </span>
              )}
              {course.sequentialLock && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="w-3 h-3 shrink-0" /> Mở khóa tuần tự
                </span>
              )}
              <span className="text-xs text-slate-500">Tác giả: {course.ownerName}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{course.title}</h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {course.description}
            </p>
          </div>

          <div className="w-full md:w-80 shrink-0 p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Tiến độ của bạn</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {course.completedLessons}/{course.lessonCount} bài ({course.progressPercent}%)
              </span>
            </div>
            <ProgressBar value={course.progressPercent} />

            {isCourseFinished && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" /> Đã hoàn thành 100% khóa học!
              </div>
            )}

            {!user ? (
              <Button
                className="w-full"
                size="lg"
                onClick={() => navigate('/login', { state: { from: `/courses/${course.slug}` } })}
              >
                <UserCheck className="w-4 h-4" />
                Đăng nhập để đăng ký học
              </Button>
            ) : !canAccessLessons ? (
              <div className="space-y-2">
                <Button
                  className="w-full"
                  size="lg"
                  disabled={enrollMutation.isPending}
                  onClick={() => enrollMutation.mutate()}
                >
                  <UserCheck className="w-4 h-4" />
                  {enrollMutation.isPending ? 'Đang đăng ký...' : 'Đăng ký khóa học'}
                </Button>
                {enrollMutation.error && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                    {getUserErrorMessage(
                      enrollMutation.error,
                      'Không thể đăng ký khóa học.',
                      'Tính năng đăng ký khóa học chưa được bật trên Backend.'
                    )}
                  </p>
                )}
                <p className="text-[11px] text-center text-slate-500">
                  Đăng ký miễn phí để mở toàn bộ bài giảng và theo dõi tiến độ.
                </p>
              </div>
            ) : (
              <>
                {course.isEnrolled && !isCourseFinished && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <UserCheck className="w-3.5 h-3.5" /> Đã đăng ký khóa học
                  </div>
                )}

                {nextLesson ? (
                  <div className="space-y-1.5">
                    <Button
                      className="w-full"
                      size="lg"
                      onClick={() => navigate(`/lessons/${nextLesson.id}`)}
                    >
                      <PlayCircle className="w-4 h-4" />
                      {isCourseFinished
                        ? 'Ôn tập lại từ bài đầu'
                        : course.completedLessons > 0
                        ? 'Học tiếp bài đang dở'
                        : 'Bắt đầu học ngay'}
                    </Button>
                    {currentTargetLesson && (
                      <p className="text-[11px] text-center text-slate-500 line-clamp-1">
                        Tiếp theo: <b>{currentTargetLesson.title}</b>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-center text-slate-400">Khóa học đang cập nhật bài giảng</p>
                )}
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Curriculum Table of Contents */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Nội dung khóa học ({course.chapterCount} chương · {course.lessonCount} bài học)
        </h2>

        <div className="space-y-4">
          {course.chapters.map((chapter) => (
            <Card key={chapter.id} className="overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">{chapter.title}</h3>
                <span className="text-xs text-slate-500">{chapter.lessons.length} bài học</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {chapter.lessons.map((lesson) => {
                  const requiresEnrollment = !canAccessLessons;
                  const blocked = requiresEnrollment || lesson.isLocked;
                  const isCurrentUpNext = canAccessLessons && currentTargetLesson?.id === lesson.id;
                  return (
                    <div
                      key={lesson.id}
                      className={cn(
                        'px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                        isCurrentUpNext
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        {lesson.isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                        ) : requiresEnrollment ? (
                          <Lock className="w-5 h-5 text-slate-400 dark:text-slate-500 shrink-0" />
                        ) : lesson.isLocked ? (
                          <Lock className="w-5 h-5 text-amber-500 shrink-0" />
                        ) : (
                          <Circle
                            className={cn(
                              'w-5 h-5 shrink-0',
                              isCurrentUpNext
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-300 dark:text-slate-600'
                            )}
                          />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {requiresEnrollment ? (
                              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                {lesson.title}
                              </span>
                            ) : lesson.isLocked ? (
                              <span className="text-sm font-medium text-slate-400 dark:text-slate-500">
                                {lesson.title} (Hoàn thành bài trước để mở khóa)
                              </span>
                            ) : (
                              <Link
                                to={`/lessons/${lesson.id}`}
                                className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                              >
                                {lesson.title}
                              </Link>
                            )}
                            {isCurrentUpNext && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-600 text-white">
                                Đang học
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {lesson.videoUrl && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                <Video className="w-3 h-3" /> Video bài giảng
                              </span>
                            )}
                            {lesson.problemCode && !blocked && (
                              <Link
                                to={`/problems/${lesson.problemCode}?lesson=${lesson.id}`}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                <Code2 className="w-3 h-3" /> Bài tập: {lesson.problemCode}
                              </Link>
                            )}
                            {lesson.problemCode && requiresEnrollment && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                                <Code2 className="w-3 h-3" /> Bài tập: {lesson.problemCode}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        {requiresEnrollment ? (
                          <Button variant="outline" size="sm" disabled>
                            <Lock className="w-3.5 h-3.5" />
                            {user ? 'Cần đăng ký' : 'Đăng nhập để học'}
                          </Button>
                        ) : lesson.isLocked ? (
                          <Button variant="outline" size="sm" disabled>
                            <Lock className="w-3.5 h-3.5" />
                            Đang khóa
                          </Button>
                        ) : (
                          <>
                            {lesson.problemCode && (
                              <Link to={`/problems/${lesson.problemCode}?lesson=${lesson.id}`}>
                                <Button variant="outline" size="sm">
                                  <Code2 className="w-3.5 h-3.5" />
                                  Làm bài {lesson.problemCode}
                                </Button>
                              </Link>
                            )}
                            <Link to={`/lessons/${lesson.id}`}>
                              <Button variant={isCurrentUpNext ? 'primary' : 'secondary'} size="sm">
                                {isCurrentUpNext ? 'Học tiếp' : 'Đọc bài'}
                              </Button>
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
