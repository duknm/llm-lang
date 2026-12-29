// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo đã xóa khóa đi theo sang danh sách
// 2026-12-29: tạo file, tab Cài đặt của khóa học, thay cho cửa sổ sửa khóa (tách từ ManagePage)

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { InviteCodePanel } from '@/components/InviteCodePanel';
import { CourseForm } from '@/components/manage/CourseForm';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { saveLastCourseId } from '@/lib/courseProgress';
import { CARDS_LOST, KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';

export function CourseSettingsPage() {
  const context = useManagedCourse();
  const { course, courseQuery, isUnconfirmed, refreshAll, showSuccess, showWriteError } = context;
  const navigate = useNavigate();
  const { user } = useAuth();
  const isPublished = course.status === 'Published';

  const publish = useMutation({
    mutationFn: () => apiClient.togglePublishCourse(course.id),
    onSuccess: (updated) => {
      showSuccess(
        updated.status === 'Published'
          ? `Đã xuất bản khóa "${updated.title}" cho người học!`
          : `Đã chuyển khóa "${updated.title}" về trạng thái Nháp.`
      );
      // Waits for it: until then the button would still do the opposite.
      return refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể đổi trạng thái xuất bản.'),
  });
  const remove = useMutation({
    mutationFn: () => apiClient.deleteCourse(course.id),
    onSuccess: () => {
      saveLastCourseId(user!.id, null, 'manage');
      showSuccess('Đã xóa khóa học.');
      void refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể xóa khóa học.'),
  });
  // After the form is gone: what was typed in it must not hold this up.
  useEffect(() => {
    if (remove.isSuccess) navigate('/manage/courses', { state: KEEP_FEEDBACK });
  }, [remove.isSuccess, navigate]);
  if (remove.isSuccess) return null;

  const isLocked = publish.isPending || remove.isPending || isUnconfirmed(courseQuery);

  return (
    <div className="grid w-full max-w-6xl items-start gap-8 px-4 py-6 sm:px-6 xl:grid-cols-2 xl:gap-12">
      <section aria-labelledby="course-info-heading" className="min-w-0 space-y-4">
        <h2 id="course-info-heading" className="text-lg font-bold text-ink">Thông tin khóa học</h2>
        <CourseForm course={course} manage={context} />
      </section>

      <div className="min-w-0 space-y-8">
        <section aria-labelledby="publish-heading" className="space-y-3">
          <h2 id="publish-heading" className="text-lg font-bold text-ink">Xuất bản</h2>
          <p className="text-sm text-ink-soft">
            {isPublished
              ? 'Khóa đang xuất bản: người học thấy và học được.'
              : 'Khóa đang là bản nháp: chỉ bạn và quản trị viên thấy.'}
          </p>
          <Button
            variant={isPublished ? 'outline' : 'success'}
            className="h-11 md:h-9"
            disabled={isLocked}
            onClick={() => publish.mutate()}
          >
            {isPublished ? 'Chuyển về Nháp' : 'Xuất bản ngay'}
          </Button>
        </section>

        {course.visibility === 'Private' && <InviteCodePanel key={course.id} course={course} />}

        <section aria-labelledby="delete-heading" className="space-y-3 rounded-xl border border-danger-line p-4">
          <h2 id="delete-heading" className="text-lg font-bold text-ink">Xóa khóa học</h2>
          <p className="text-sm text-ink-soft">Xóa hết chương, bài, quiz và tiến độ của người học. Không lấy lại được.</p>
          <Button
            variant="danger"
            className="h-11 md:h-9"
            disabled={isLocked}
            onClick={() => {
              if (window.confirm(`Xóa khóa học "${course.title}"?${course.lessonCount > 0 ? CARDS_LOST : ''}`)) remove.mutate();
            }}
          >
            Xóa khóa học
          </Button>
        </section>
      </div>
    </div>
  );
}
