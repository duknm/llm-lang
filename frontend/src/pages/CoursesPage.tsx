// LỊCH SỬ THAY ĐỔI
// 2026-12-23: hiện ngôn ngữ và nhãn kỳ thi của khóa học
// 2026-12-18: bỏ câu chữ chấm tự động trong mô tả trang

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Layers, Search, User as UserIcon } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Card, Input, ProgressBar, Select } from '@/components/ui/primitives';
import type { CourseLevel } from '@/types/api';

const LEVEL_LABELS: Record<CourseLevel, string> = {
  Beginner: 'Cơ bản',
  Intermediate: 'Trung cấp',
  Advanced: 'Nâng cao',
};

export function CoursesPage() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<string>('');

  const { data: courses = [], isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['courses'],
    queryFn: () => apiClient.getCourses(),
  });

  const filtered = courses.filter((c) => {
    if (level && c.level !== level) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Danh sách khóa học</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Học lý thuyết Markdown kết hợp video ngay trong từng bài học
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Tìm tên khóa học..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select className="w-40" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Mọi cấp độ</option>
            <option value="Beginner">Cơ bản</option>
            <option value="Intermediate">Trung cấp</option>
            <option value="Advanced">Nâng cao</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Đang tải danh sách khóa học...</div>
      ) : error ? (
        <Card className="p-10 text-center space-y-3">
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {getUserErrorMessage(error, 'Không tải được danh sách khóa học.')}
          </p>
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            Tải lại
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center text-sm text-slate-500">
          Không tìm thấy khóa học đã xuất bản nào phù hợp với bộ lọc.
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((course) => (
            <Card
              key={course.id}
              className="overflow-hidden flex flex-col justify-between hover:border-indigo-400 dark:hover:border-indigo-500 transition-all"
            >
              <div>
                <div className="h-28 bg-gradient-to-br from-indigo-600 via-indigo-500 to-emerald-500 p-5 flex flex-col justify-between text-white">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap gap-1.5">
                      {[LEVEL_LABELS[course.level], course.languageName, course.track].filter(Boolean).map((label) => (
                        <span
                          key={label}
                          className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/20 backdrop-blur-sm"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                    <span className="shrink-0 text-xs font-medium bg-slate-950/30 px-2.5 py-0.5 rounded-full">
                      {course.lessonCount} bài học
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-indigo-100">
                    <UserIcon className="w-3.5 h-3.5" />
                    {course.ownerName}
                  </div>
                </div>

                <div className="p-5">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white line-clamp-2">{course.title}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{course.description}</p>

                  <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      {course.chapterCount} chương
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      {course.completedLessons}/{course.lessonCount} đã hoàn thành
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Tiến độ khóa học</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{course.progressPercent}%</span>
                  </div>
                  <ProgressBar value={course.progressPercent} />
                </div>

                <Link to={`/courses/${course.slug}`} className="block">
                  <Button className="w-full">
                    {course.completedLessons > 0 ? 'Tiếp tục học' : 'Xem mục lục khóa học'}
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
