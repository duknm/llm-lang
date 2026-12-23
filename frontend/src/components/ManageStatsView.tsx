// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem
// 2026-12-18: gỡ thẻ bài tập, tỉ lệ AC, phân bố verdict / ngôn ngữ và bảng thống kê theo bài tập

/**
 * Giao diện Dashboard Thống kê dành cho Admin và Author trong khu Quản lý (/manage):
 * hiển thị số khóa học, bài học và tài khoản / học viên.
 */
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Users } from 'lucide-react';
import { apiClient } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Card } from '@/components/ui/primitives';

export function ManageStatsView() {
  const query = useQuery({ queryKey: ['manage-stats'], queryFn: () => apiClient.getManageStats() });
  const stats = shownData(query);

  return (
    <div className="space-y-6">
      <QueryStatus
        query={query}
        loading="Đang tổng hợp dữ liệu thống kê..."
        fallback="Không tải được dữ liệu thống kê."
        notFound="API thống kê quản trị đang chờ Backend triển khai."
      />
      {stats && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Card className="p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Khóa học &amp; Bài giảng</span>
              <BookOpen className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {stats.publishedCourses + stats.draftCourses}{' '}
              <span className="text-xs font-medium text-slate-500">khóa</span>
            </div>
            <div className="text-xs text-slate-500">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {stats.publishedCourses} xuất bản
              </span>{' '}
              · {stats.draftCourses} bản nháp · {stats.totalLessons} bài học
            </div>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{stats.scope === 'all' ? 'Tài khoản hệ thống' : 'Học viên tham gia'}</span>
              <Users className="w-4 h-4 text-purple-500" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {stats.scope === 'all' ? stats.totalUsers : stats.totalLearners}
            </div>
            <div className="text-xs text-slate-500">
              {stats.scope === 'all'
                ? `${stats.totalLearners} người học · ${stats.totalAuthors} tác giả`
                : 'Học viên đã đăng ký các khóa học của bạn'}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
