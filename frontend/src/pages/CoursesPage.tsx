// LỊCH SỬ THAY ĐỔI
// 2026-12-28: nút trên điện thoại cao ít nhất 44px
// 2026-12-25: thêm lối vào Nhập mã mời, nhãn Riêng tư
// 2026-12-24: ô tìm kiếm vừa màn hình hẹp
// 2026-12-24: màu theo vai trò, đầu thẻ một màu, mèo khi không có kết quả; viết lại mô tả trang
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem
// 2026-12-23: hiện ngôn ngữ và nhãn kỳ thi của khóa học
// 2026-12-18: bỏ câu chữ chấm tự động trong mô tả trang

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, KeyRound, Layers, Search, User as UserIcon } from 'lucide-react';
import { apiClient } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, Card, Input, ProgressBar, Select, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import type { CourseLevel } from '@/types/api';

const LEVEL_LABELS: Record<CourseLevel, string> = {
  Beginner: 'Cơ bản',
  Intermediate: 'Trung cấp',
  Advanced: 'Nâng cao',
};

export function CoursesPage() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<string>('');

  // Renders again when the user changes, so the courses and progress of the previous one are replaced.
  useAuth();
  const query = useQuery({ queryKey: ['courses'], queryFn: () => apiClient.getCourses() });

  const filtered = shownData(query)?.filter((c) => {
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
          <h1 className="text-2xl font-bold text-ink">Danh sách khóa học</h1>
          <p className="text-sm text-ink-muted mt-1">
            Bài giảng, từ vựng và quiz trong từng bài học
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64 max-w-full">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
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
          <Link to="/join" className={buttonClass('outline', 'md', 'h-11 md:h-9')}>
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            Nhập mã mời
          </Link>
        </div>
      </div>

      <QueryStatus query={query} loading="Đang tải danh sách khóa học..." fallback="Không tải được danh sách khóa học." />
      {filtered && (filtered.length === 0 ? (
        <EmptyCard pose="confused">Không tìm thấy khóa học đã xuất bản nào phù hợp với bộ lọc.</EmptyCard>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((course) => (
            <Card
              key={course.id}
              className="overflow-hidden flex flex-col justify-between hover:border-accent-text transition-colors"
            >
              <div>
                <div className="h-24 border-b border-line bg-accent-soft p-5 flex flex-col justify-between text-ink">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap gap-1.5">
                      {[LEVEL_LABELS[course.level], course.languageName, course.track].filter(Boolean).map((label) => (
                        <span
                          key={label}
                          className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-surface text-ink-soft"
                        >
                          {label}
                        </span>
                      ))}
                      <PrivateBadge course={course} />
                    </div>
                    <span className="shrink-0 text-xs font-medium">
                      {course.lessonCount} bài học
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <UserIcon className="w-3.5 h-3.5" />
                    {course.ownerName}
                  </div>
                </div>

                <div className="p-5">
                  <h2 className="text-lg font-bold text-ink line-clamp-2">{course.title}</h2>
                  <p className="mt-2 text-sm text-ink-soft line-clamp-3">{course.description}</p>

                  <div className="mt-4 flex items-center gap-4 text-xs text-ink-muted">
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

              <div className="px-5 pb-5 pt-3 border-t border-line space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-muted">Tiến độ khóa học</span>
                    <span className="font-bold text-accent-text">{course.progressPercent}%</span>
                  </div>
                  <ProgressBar value={course.progressPercent} />
                </div>

                <Link to={`/courses/${course.slug}`} className="block">
                  <Button className="h-11 w-full md:h-9">
                    {course.completedLessons > 0 ? 'Tiếp tục học' : 'Xem mục lục khóa học'}
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      ))}
    </div>
  );
}
