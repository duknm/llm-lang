// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu hỏi khi xóa khóa nói rõ bài về nhà cũng mất
// 2026-12-29: xuất bản và xóa khóa chuyển sang useCourseActions, dùng chung với thẻ khóa học
// 2026-12-29: lời báo đã xóa khóa đi theo sang danh sách
// 2026-12-29: tạo file, tab Cài đặt của khóa học, thay cho cửa sổ sửa khóa (tách từ ManagePage)

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { InviteCodePanel } from '@/components/InviteCodePanel';
import { CourseForm } from '@/components/manage/CourseForm';
import { useCourseActions } from '@/components/manage/useCourseActions';
import { Button } from '@/components/ui/primitives';
import { KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import { useManagedCourse } from '@/pages/manage/ManageCourseLayout';

export function CourseSettingsPage() {
  const context = useManagedCourse();
  const { course, courseQuery } = context;
  const navigate = useNavigate();
  const { isLocked, isRemoved, publishLabel, togglePublish, askToRemove } = useCourseActions(course, courseQuery, context);
  const isPublished = course.status === 'Published';

  // After the form is gone: what was typed in it must not hold this up.
  useEffect(() => {
    if (isRemoved) navigate('/manage/courses', { state: KEEP_FEEDBACK });
  }, [isRemoved, navigate]);
  if (isRemoved) return null;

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
            onClick={togglePublish}
          >
            {publishLabel}
          </Button>
        </section>

        {course.visibility === 'Private' && <InviteCodePanel key={course.id} course={course} />}

        <section aria-labelledby="delete-heading" className="space-y-3 rounded-xl border border-danger-line p-4">
          <h2 id="delete-heading" className="text-lg font-bold text-ink">Xóa khóa học</h2>
          <p className="text-sm text-ink-soft">Xóa hết chương, bài, quiz, bài về nhà và tiến độ của người học. Không lấy lại được.</p>
          <Button variant="danger" className="h-11 md:h-9" disabled={isLocked} onClick={askToRemove}>
            Xóa khóa học
          </Button>
        </section>
      </div>
    </div>
  );
}
