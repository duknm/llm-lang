// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu phụ đề không nhắc từ vựng, vì khóa Toán không có
// 2026-12-29: mỗi khóa một thẻ (CourseCards); tìm không cần gõ dấu; ô tìm rộng hết hàng trên điện thoại
// 2026-12-29: mỗi khóa một dòng (CourseRows) thay cho thẻ; ô tìm và ô lọc cao 44px trên điện thoại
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
import { KeyRound, Search } from 'lucide-react';
import { apiClient } from '@/api/client';
import { CourseCards } from '@/components/CourseCards';
import { LEVEL_LABELS } from '@/components/CourseLabels';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Input, Select, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { cn, searchText } from '@/lib/utils';

export function CoursesPage() {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<string>('');

  // Renders again when the user changes, so the courses and progress of the previous one are replaced.
  const { user } = useAuth();
  const query = useQuery({ queryKey: ['courses'], queryFn: () => apiClient.getCourses() });

  const wanted = searchText(search.trim());
  const filtered = shownData(query)?.filter(
    (c) => (!level || c.level === level) && searchText(`${c.title}\n${c.description}`).includes(wanted)
  );

  return (
    // As wide as the home page next to the side menu, or as the header above it for a guest.
    <div className={cn('w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8', user ? 'max-w-[95rem]' : 'mx-auto max-w-7xl')}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Danh sách khóa học</h1>
          <p className="text-sm text-ink-muted mt-1">
            Bài giảng và quiz trong từng bài học
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              aria-label="Tìm khóa học"
              className="h-11 pl-9 md:h-9"
              placeholder="Tìm tên khóa học..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select aria-label="Cấp độ" className="h-11 w-40 md:h-9" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Mọi cấp độ</option>
            {Object.entries(LEVEL_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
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
        <CourseCards courses={filtered} />
      ))}
    </div>
  );
}
