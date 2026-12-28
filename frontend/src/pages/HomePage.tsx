// LỊCH SỬ THAY ĐỔI
// 2026-12-28: người đã đăng nhập thấy LearnerHome; trang giới thiệu chỉ còn cho khách
// 2026-12-25: thêm lối vào Nhập mã mời, nhãn Riêng tư
// 2026-12-24: hero có mèo mun trên trăng khuyết, màu theo vai trò; câu giới thiệu nói đúng cách tính tiến độ
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem
// 2026-12-18: gỡ khung code mẫu, bảng xếp hạng, link kho bài tập và phần giới thiệu chấm code; giữ danh sách khóa học

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, KeyRound } from 'lucide-react';
import { apiClient, getStoredToken } from '@/api/client';
import { Cat } from '@/components/Cat';
import { EmptyCard } from '@/components/EmptyCard';
import { LearnerHome } from '@/components/LearnerHome';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, Card, ProgressBar, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';

export function HomePage() {
  const { user, isLoading } = useAuth();
  // The key: nothing of one user stays on the page of the next.
  if (user) return <LearnerHome key={user.id} user={user} />;
  // Someone with a token is probably logged in: do not show the introduction first.
  if (isLoading && getStoredToken()) {
    return (
      <p role="status" className="py-16 text-center text-sm text-ink-muted">
        Đang tải trang chủ...
      </p>
    );
  }
  return <GuestHome />;
}

function GuestHome() {
  const query = useQuery({ queryKey: ['courses'], queryFn: () => apiClient.getCourses() });
  const courses = shownData(query);

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="border-b border-line bg-surface py-10 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-6 sm:gap-10">
          <div className="space-y-6">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink leading-tight">
              Học theo lộ trình,{' '}
              <span className="text-accent-text">từng bài một</span>.
            </h1>

            <p className="text-base sm:text-lg text-ink-soft max-w-2xl leading-relaxed">
              Khóa học chia theo chương và bài học. Bài có quiz thì xong khi bạn đạt quiz, bài
              không có quiz thì bạn tự đánh dấu đã học.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/courses">
                <Button size="lg">
                  Khám phá khóa học
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/join" className={buttonClass('outline', 'lg')}>
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                Nhập mã mời
              </Link>
            </div>
          </div>
          <Cat className="h-40 w-40 shrink-0 self-center sm:h-60 sm:w-60" />
        </div>
      </section>

      {/* Featured Courses */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-accent-text" />
            Lộ trình khóa học nổi bật
          </h2>
          <Link to="/courses" className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-accent-text hover:underline">
            Xem tất cả →
          </Link>
        </div>

        <QueryStatus query={query} loading="Đang tải danh sách khóa học..." fallback="Không tải được danh sách khóa học." />
        {courses && (courses.length === 0 ? (
          <EmptyCard pose="sleepy">Chưa có khóa học nào được xuất bản.</EmptyCard>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((course) => (
              <Card key={course.id} className="p-5 flex flex-col justify-between hover:border-accent-text transition-colors">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-accent-soft text-accent-text">
                        {course.level === 'Beginner' ? 'Cơ bản' : course.level === 'Intermediate' ? 'Trung cấp' : 'Nâng cao'}
                      </span>
                      <PrivateBadge course={course} />
                    </div>
                    <span className="text-xs text-ink-muted">
                      {course.chapterCount} chương · {course.lessonCount} bài
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-ink line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-ink-soft line-clamp-2">
                    {course.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-line space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-ink-muted">
                      <span>Tiến độ hoàn thành</span>
                      <span className="font-semibold text-ink-soft">{course.progressPercent}%</span>
                    </div>
                    <ProgressBar value={course.progressPercent} />
                  </div>
                  <Link to={`/courses/${course.slug}`} className="block">
                    <Button variant="secondary" className="h-11 w-full md:h-9">
                      Vào học ngay
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
