// LỊCH SỬ THAY ĐỔI
// 2026-12-25: thêm nhãn Riêng tư; đăng ký xong làm mới mọi cache của khóa học
// 2026-12-24: lỗi đăng ký khóa có icon
// 2026-12-24: màu theo vai trò; nhãn bản nháp có icon; câu báo không đăng ký được dễ hiểu hơn
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem; chỉ ghi không tìm thấy khóa học khi 404; thêm nút Tải lại
// 2026-12-23: chưa kiểm tra xong phiên thì khóa nút đăng nhập để đăng ký học
// 2026-12-23: hiện ngôn ngữ và nhãn kỳ thi của khóa học
// 2026-12-18: gỡ link và nút làm bài tập trong danh sách bài học

import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  EyeOff,
  Lock,
  PlayCircle,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import { apiClient, getUserErrorMessage, isAccessLost, isEndpointUnavailableError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { cn } from '@/lib/utils';

export function CourseDetailPage() {
  const { slug = '' } = useParams();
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
          <Link to="/courses">
            <Button variant="outline">Quay lại danh sách khóa học</Button>
          </Link>
        </div>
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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" />
        Tất cả khóa học
      </Link>

      <QueryStatus query={query} loading="" fallback="Không tải được khóa học." />

      {/* Course Header */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex-1 min-w-0 space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent-text">
                {course.level === 'Beginner' ? 'Cơ bản' : course.level === 'Intermediate' ? 'Trung cấp' : 'Nâng cao'}
              </span>
              {[course.languageName, course.track].filter(Boolean).map((label) => (
                <span
                  key={label}
                  className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-raised text-ink-soft"
                >
                  {label}
                </span>
              ))}
              <PrivateBadge course={course} />
              {course.status === 'Draft' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-soft text-warning">
                  <EyeOff className="w-3 h-3 shrink-0" /> Bản nháp (Chỉ Tác giả / Admin thấy)
                </span>
              )}
              {course.sequentialLock && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-raised text-ink-soft">
                  <Lock className="w-3 h-3 shrink-0" /> Mở khóa tuần tự
                </span>
              )}
              <span className="text-xs text-ink-muted">Tác giả: {course.ownerName}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">{course.title}</h1>
            <p className="text-sm sm:text-base text-ink-soft leading-relaxed">
              {course.description}
            </p>
          </div>

          <div className="w-full md:w-80 shrink-0 p-4 rounded-xl bg-page border border-line space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted font-medium">Tiến độ của bạn</span>
              <span className="font-bold text-accent-text">
                {course.completedLessons}/{course.lessonCount} bài ({course.progressPercent}%)
              </span>
            </div>
            <ProgressBar value={course.progressPercent} />

            {isCourseFinished && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                <Sparkles className="w-3.5 h-3.5" /> Đã hoàn thành 100% khóa học!
              </div>
            )}

            {!user ? (
              <Button
                className="w-full"
                size="lg"
                disabled={isSessionLoading || sessionError !== null}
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
                  <StatusText tone="danger" role="alert" className="text-xs">
                    {getUserErrorMessage(
                      enrollMutation.error,
                      'Không thể đăng ký khóa học.',
                      'Không tìm thấy khóa học này, có thể khóa đã bị gỡ.'
                    )}
                  </StatusText>
                )}
                <p className="text-[11px] text-center text-ink-muted">
                  Đăng ký miễn phí để mở toàn bộ bài giảng và theo dõi tiến độ.
                </p>
              </div>
            ) : (
              <>
                {course.isEnrolled && !isCourseFinished && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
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
                      <p className="text-[11px] text-center text-ink-muted line-clamp-1">
                        Tiếp theo: <b>{currentTargetLesson.title}</b>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-center text-ink-muted">Khóa học đang cập nhật bài giảng</p>
                )}
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Curriculum Table of Contents */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-ink flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-accent-text" />
          Nội dung khóa học ({course.chapterCount} chương · {course.lessonCount} bài học)
        </h2>

        <div className="space-y-4">
          {course.chapters.map((chapter) => (
            <Card key={chapter.id} className="overflow-hidden">
              <div className="px-5 py-3.5 bg-raised border-b border-line flex items-center justify-between">
                <h3 className="font-semibold text-sm sm:text-base text-ink">{chapter.title}</h3>
                <span className="text-xs text-ink-muted">{chapter.lessons.length} bài học</span>
              </div>

              <div className="divide-y divide-line">
                {chapter.lessons.map((lesson) => {
                  const requiresEnrollment = !canAccessLessons;
                  const isCurrentUpNext = canAccessLessons && currentTargetLesson?.id === lesson.id;
                  return (
                    <div
                      key={lesson.id}
                      className={cn(
                        'px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                        isCurrentUpNext
                          ? 'bg-accent-soft'
                          : 'hover:bg-raised'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        {lesson.isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
                        ) : requiresEnrollment ? (
                          <Lock className="w-5 h-5 text-ink-muted shrink-0" />
                        ) : lesson.isLocked ? (
                          <Lock className="w-5 h-5 text-warning shrink-0" />
                        ) : (
                          <Circle
                            className={cn(
                              'w-5 h-5 shrink-0',
                              isCurrentUpNext
                                ? 'text-accent-text'
                                : 'text-ink-muted'
                            )}
                          />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {requiresEnrollment ? (
                              <span className="text-sm font-medium text-ink-soft">
                                {lesson.title}
                              </span>
                            ) : lesson.isLocked ? (
                              <span className="text-sm font-medium text-ink-muted">
                                {lesson.title} (Hoàn thành bài trước để mở khóa)
                              </span>
                            ) : (
                              <Link
                                to={`/lessons/${lesson.id}`}
                                className="text-sm font-medium text-ink hover:text-accent-text"
                              >
                                {lesson.title}
                              </Link>
                            )}
                            {isCurrentUpNext && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-accent text-on-accent">
                                Đang học
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {lesson.videoUrl && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                                <Video className="w-3 h-3" /> Video bài giảng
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
