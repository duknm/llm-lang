// LỊCH SỬ THAY ĐỔI
// 2026-12-18: gỡ thẻ bài tập, tỉ lệ AC, phân bố verdict / ngôn ngữ và bảng thống kê theo bài tập

/**
 * Giao diện Dashboard Thống kê dành cho Admin và Author trong khu Quản lý (/manage):
 * hiển thị số khóa học, bài học và tài khoản / học viên.
 */
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Users } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Card } from '@/components/ui/primitives';

export function ManageStatsView() {
  const { data: stats, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['manage-stats'],
    queryFn: () => apiClient.getManageStats(),
  });

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Đang tổng hợp dữ liệu thống kê...
      </div>
    );
  }

  if (error || !stats) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
          {getUserErrorMessage(
            error,
            'Không tải được dữ liệu thống kê.',
            'API thống kê quản trị đang chờ Backend triển khai.'
          )}
        </p>
        <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          Tải lại
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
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
    </div>
  );
}
