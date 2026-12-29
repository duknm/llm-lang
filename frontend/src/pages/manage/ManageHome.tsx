// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo đi theo khi tự chuyển trang
// 2026-12-29: tạo file, /manage mở thẳng khóa đang quản lý gần nhất

import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { EmptyCard } from '@/components/EmptyCard';
import { NewCourseDialog } from '@/components/manage/CourseForm';
import { QueryStatus } from '@/components/QueryStatus';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { readLastCourseId, saveLastCourseId } from '@/lib/courseProgress';
import { KEEP_FEEDBACK, useManage } from '@/pages/manage/ManageArea';

/** The course opened last was deleted, or is not this user's any more. */
function CourseGone({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const { showFeedback } = useManage();
  useEffect(() => {
    // Forgotten, or this page would lead here every time.
    saveLastCourseId(userId, null, 'manage');
    showFeedback({ text: 'Khóa bạn mở lần trước đã bị xóa hoặc bạn không còn quyền sửa. Hãy chọn khóa khác.', isError: true });
    navigate('/manage/courses', { replace: true, state: KEEP_FEEDBACK });
    // Once, when it is found out.
  }, []);
  return null;
}

export function ManageHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const manage = useManage();
  const { courses, coursesQuery } = manage;
  const [isCreating, setIsCreating] = useState(false);
  const [lastId] = useState(() => readLastCourseId(user!.id, 'manage'));

  const isKnown = courses?.some((course) => course.id === lastId);
  // While a course is being created the list may already have it: opening it is up to the dialog, with its message.
  if (courses?.length && !isCreating) {
    if (!lastId || isKnown) return <Navigate to={`/manage/courses/${lastId ?? courses[0].id}`} replace />;
    // A list from before could miss a course that is new. One that cannot be loaded says nothing about it.
    if (!coursesQuery.isFetching && !coursesQuery.error) return <CourseGone userId={user!.id} />;
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-ink">Quản lý khóa học</h1>
      {courses?.length === 0 ? (
        <EmptyCard pose="sleepy">
          <p>Chưa có khóa học nào. Tạo khóa đầu tiên rồi thêm chương và bài học.</p>
          <Button size="lg" className="mt-4" onClick={() => setIsCreating(true)}>
            <Plus aria-hidden="true" className="h-4 w-4" /> Tạo khóa học
          </Button>
        </EmptyCard>
      ) : coursesQuery.error ? null : (
        <p role="status" className="py-6 text-center text-sm text-ink-muted">Đang tải khóa học quản lý...</p>
      )}
      {coursesQuery.error && (
        <QueryStatus query={coursesQuery} loading="" fallback="Không tải được danh sách khóa học quản lý." />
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
