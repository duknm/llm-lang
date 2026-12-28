// LỊCH SỬ THAY ĐỔI
// 2026-12-28: mục lục gập theo chương (CourseOutline); nút học tiếp kèm tên bài nằm ngay dưới tên khóa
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
  EyeOff,
  Lock,
  PlayCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiClient, getUserErrorMessage, isAccessLost, isEndpointUnavailableError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { CourseOutline } from '@/components/CourseOutline';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Card, ProgressBar, buttonClass } from '@/components/ui/primitives';
import { refreshCourseData } from '@/lib/courseCache';
import { canOpenLessons, findNextLesson, isFinished } from '@/lib/courseProgress';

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

  const firstLesson = course.chapters.flatMap((ch) => ch.lessons)[0];
  const isCourseFinished = isFinished(course);
  const canAccessLessons = canOpenLessons(user, course);
  const nextLesson = canAccessLessons ? findNextLesson(course) : undefined;
  const targetLesson = nextLesson ?? firstLesson;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-4 sm:space-y-6 md:py-8">
      <Link
        to="/courses"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" />
        Tất cả khóa học
      </Link>

      <QueryStatus query={query} loading="" fallback="Không tải được khóa học." />

      {/* Course Header */}
      <Card className="p-4 sm:p-8">
        {/* On a phone the progress and its button come right after the title. */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-3 md:self-end">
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
            <h1 className="break-words text-2xl sm:text-3xl font-extrabold text-ink">{course.title}</h1>
          </div>

          <div className="p-4 rounded-xl bg-page border border-line space-y-3 md:col-start-2 md:row-span-2 md:row-start-1 md:self-center">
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

                {targetLesson ? (
                  <Link
                    to={`/lessons/${targetLesson.id}`}
                    className={buttonClass('primary', 'lg', 'h-auto min-h-11 w-full py-2')}
                  >
                    <PlayCircle aria-hidden="true" className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 break-words">
                      {isCourseFinished
                        ? 'Ôn tập lại từ bài đầu'
                        : `${course.completedLessons > 0 ? 'Học tiếp' : 'Bắt đầu học'}: ${targetLesson.title}`}
                    </span>
                  </Link>
                ) : (
                  <p className="text-xs text-center text-ink-muted">Khóa học đang cập nhật bài giảng</p>
                )}
              </>
            )}
          </div>

          <p className="min-w-0 break-words text-sm sm:text-base text-ink-soft leading-relaxed">{course.description}</p>
        </div>
      </Card>

      {/* Curriculum Table of Contents */}
      <section aria-labelledby="outline-heading" className="space-y-4">
        <h2 id="outline-heading" className="text-lg font-bold text-ink flex items-center gap-2">
          <BookOpen aria-hidden="true" className="w-5 h-5 shrink-0 text-accent-text" />
          Nội dung khóa học ({course.chapterCount} chương · {course.lessonCount} bài học)
        </h2>
        {course.chapters.length > 0 && (
          <Card className="overflow-hidden">
            <CourseOutline
              chapters={course.chapters}
              nextLessonId={nextLesson?.id}
              noAccessReason={canAccessLessons ? undefined : user ? 'Cần đăng ký' : 'Đăng nhập để học'}
            />
          </Card>
        )}
      </section>
    </div>
  );
}
