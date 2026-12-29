// LỊCH SỬ THAY ĐỔI
// 2026-12-29: gom thành một dòng phía trên bảng khóa học, bỏ các thẻ
// 2026-12-24: màu theo vai trò; câu báo không có số liệu dễ hiểu hơn
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem
// 2026-12-18: gỡ thẻ bài tập, tỉ lệ AC, phân bố verdict / ngôn ngữ và bảng thống kê theo bài tập

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';

/** One line of numbers: of the whole site for Admin, of their own courses for an author. */
export function ManageStatsView() {
  const query = useQuery({ queryKey: ['manage-stats'], queryFn: () => apiClient.getManageStats() });
  const stats = shownData(query);

  return (
    <>
      <QueryStatus
        query={query}
        loading="Đang tổng hợp dữ liệu thống kê..."
        fallback="Không tải được dữ liệu thống kê."
        notFound="Không tìm thấy số liệu thống kê. Vui lòng thử lại sau."
      />
      {stats && (
        <ul aria-label="Thống kê" className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
          <li>
            <b className="text-ink">{stats.publishedCourses + stats.draftCourses}</b> khóa ({stats.publishedCourses} xuất
            bản, {stats.draftCourses} bản nháp)
          </li>
          <li>
            <b className="text-ink">{stats.totalLessons}</b> bài học
          </li>
          <li>
            <b className="text-ink">{stats.totalLearners}</b> người học
            {stats.scope === 'author' && ' đã đăng ký khóa của bạn'}
          </li>
          {stats.scope === 'all' && (
            <li>
              <b className="text-ink">{stats.totalAuthors}</b> tác giả, <b className="text-ink">{stats.totalUsers}</b> tài
              khoản
            </li>
          )}
        </ul>
      )}
    </>
  );
}
