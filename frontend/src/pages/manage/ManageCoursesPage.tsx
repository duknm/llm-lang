// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo đã tạo khóa đi theo sang khóa đó
// 2026-12-29: tạo file, bảng mọi khóa học đang quản lý (tách từ ManagePage)

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { EmptyCard } from '@/components/EmptyCard';
import { NewCourseDialog, VISIBILITIES } from '@/components/manage/CourseForm';
import { CourseStatus } from '@/components/manage/CourseStatus';
import { ManageStatsView } from '@/components/ManageStatsView';
import { PrivateBadge } from '@/components/PrivateBadge';
import { QueryStatus } from '@/components/QueryStatus';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { KEEP_FEEDBACK, useManage } from '@/pages/manage/ManageArea';

const cell = 'px-3 py-2.5';

export function ManageCoursesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const manage = useManage();
  const { courses, coursesQuery } = manage;
  const [isCreating, setIsCreating] = useState(false);
  const isAdmin = user?.role === 'Admin';

  return (
    <div className="w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">Tất cả khóa học</h1>
        <Button className="h-11 md:h-9" onClick={() => setIsCreating(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" /> Tạo khóa học
        </Button>
      </div>
      <ManageStatsView />

      <QueryStatus
        query={coursesQuery}
        loading="Đang tải khóa học quản lý..."
        fallback="Không tải được danh sách khóa học quản lý."
      />
      {courses?.length === 0 && (
        <EmptyCard pose="sleepy">Chưa có khóa học nào. Bấm "Tạo khóa học" để bắt đầu.</EmptyCard>
      )}
      {courses && courses.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-ink-muted">
            <tr className="border-b border-line">
              <th scope="col" className={cell}>Khóa học</th>
              {isAdmin && <th scope="col" className={`${cell} hidden md:table-cell`}>Tác giả</th>}
              <th scope="col" className={`${cell} hidden sm:table-cell`}>Trạng thái</th>
              <th scope="col" className={`${cell} hidden sm:table-cell`}>Chế độ</th>
              <th scope="col" className={`${cell} text-right`}>Chương</th>
              <th scope="col" className={`${cell} text-right`}>Bài</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr key={course.id} className="border-b border-line hover:bg-raised">
                <th scope="row" className={`${cell} break-words font-normal`}>
                  <Link
                    to={`/manage/courses/${course.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-ink hover:text-accent-text hover:underline md:min-h-0"
                  >
                    {course.title}
                  </Link>
                  <span className="flex flex-wrap gap-1.5 sm:hidden">
                    <CourseStatus status={course.status} />
                    <PrivateBadge course={course} />
                  </span>
                </th>
                {isAdmin && <td className={`${cell} hidden break-words text-ink-soft md:table-cell`}>{course.ownerName}</td>}
                <td className={`${cell} hidden sm:table-cell`}>
                  <CourseStatus status={course.status} />
                </td>
                <td className={`${cell} hidden text-ink-soft sm:table-cell`}>
                  {/* An older API does not say. */}
                  {course.visibility === 'Private' ? (
                    <PrivateBadge course={course} />
                  ) : (
                    course.visibility && VISIBILITIES[course.visibility].label
                  )}
                </td>
                <td className={`${cell} text-right tabular-nums text-ink-soft`}>{course.chapterCount}</td>
                <td className={`${cell} text-right tabular-nums text-ink-soft`}>{course.lessonCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {isCreating && (
        <NewCourseDialog
          manage={manage}
          onClose={() => setIsCreating(false)}
          onSaved={(saved) => navigate(`/manage/courses/${saved.id}`, { state: KEEP_FEEDBACK })}
        />
      )}
    </div>
  );
}
