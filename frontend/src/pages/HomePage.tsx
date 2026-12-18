// LỊCH SỬ THAY ĐỔI
// 2026-12-18: gỡ khung code mẫu, bảng xếp hạng, link kho bài tập và phần giới thiệu chấm code; giữ danh sách khóa học

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Card, ProgressBar } from '@/components/ui/primitives';

export function HomePage() {
  const {
    data: courses = [],
    isLoading: coursesLoading,
    error: coursesError,
    isFetching: coursesFetching,
    refetch: refetchCourses,
  } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiClient.getCourses(),
  });

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            Học theo lộ trình,{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-emerald-500">
              từng bài một
            </span>
            .
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Khóa học chia theo chương và bài học. Đánh dấu hoàn thành từng bài để theo dõi tiến độ của bạn.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/courses">
              <Button size="lg">
                Khám phá khóa học
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Featured Courses */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Lộ trình khóa học nổi bật
          </h2>
          <Link to="/courses" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
            Xem tất cả →
          </Link>
        </div>

        {coursesLoading ? (
          <Card className="p-8 text-center text-sm text-slate-500">Đang tải danh sách khóa học...</Card>
        ) : coursesError ? (
          <Card className="p-8 text-center space-y-3">
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {getUserErrorMessage(coursesError, 'Không kết nối được tới máy chủ khóa học.')}
            </p>
            <Button variant="outline" size="sm" disabled={coursesFetching} onClick={() => void refetchCourses()}>
              Tải lại
            </Button>
          </Card>
        ) : courses.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-500">Chưa có khóa học nào được xuất bản.</Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((course) => (
              <Card key={course.id} className="p-5 flex flex-col justify-between hover:border-indigo-400 transition-colors">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {course.level === 'Beginner' ? 'Cơ bản' : course.level === 'Intermediate' ? 'Trung cấp' : 'Nâng cao'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {course.chapterCount} chương · {course.lessonCount} bài
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {course.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Tiến độ hoàn thành</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{course.progressPercent}%</span>
                    </div>
                    <ProgressBar value={course.progressPercent} />
                  </div>
                  <Link to={`/courses/${course.slug}`} className="block">
                    <Button variant="secondary" className="w-full">
                      Vào học ngay
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
