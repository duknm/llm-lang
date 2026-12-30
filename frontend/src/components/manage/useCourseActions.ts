// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu hỏi khi xóa khóa nói rõ bài về nhà cũng mất
// 2026-12-29: chặn ngay lúc bấm, trước khi hỏi: hai lần bấm liền nhau chỉ gửi một lần
// 2026-12-29: tạo file, xuất bản, đổi chế độ và xóa một khóa học, dùng chung cho thẻ khóa học và tab Cài đặt (tách từ CourseSettingsPage)

import { useIsMutating, useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { describeSave, toForm, visibilityQuestion } from '@/components/manage/CourseForm';
import { CARDS_LOST, type ManageContext } from '@/pages/manage/ManageArea';
import type { CourseSummary, CourseVisibility } from '@/types/api';

const HOMEWORK_LOST = ' Bài về nhà đã giao và bài học viên đã nộp cũng mất.';

/**
 * What can be done to a course at once, without its form.
 * @param query where `course` comes from: after a change without an answer, nothing can be pressed until it is loaded again
 */
export function useCourseActions(
  course: CourseSummary,
  query: UseQueryResult<unknown>,
  { isUnconfirmed, refreshAll, showFeedback, showSuccess, showWriteError }: ManageContext
) {
  const queryClient = useQueryClient();
  // By key and not by `isPending`: a card may be filtered away and come back while its change is still under way.
  const mutationKey = ['change-course', course.id];
  const isChanging = useIsMutating({ mutationKey }) > 0;
  /** `isChanging` is only true once the page is drawn again: a second press can come before that. */
  const ifFree = (action: () => void) => {
    if (queryClient.isMutating({ mutationKey }) === 0) action();
  };

  const publish = useMutation({
    mutationKey,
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

  const setVisibility = useMutation({
    mutationKey,
    mutationFn: async (visibility: CourseVisibility) => {
      // A save sends the whole course: what is on screen may be older than what someone else has saved since.
      const latest = await apiClient.getManageCourseDetail(course.id);
      const saved = await apiClient.updateCourse(course.id, { ...toForm(latest), visibility });
      return describeSave(saved, visibility, latest.visibility);
    },
    onSuccess: (feedback) => {
      showFeedback(feedback);
      return refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể đổi chế độ của khóa học.'),
  });

  const remove = useMutation({
    mutationKey,
    mutationFn: () => apiClient.deleteCourse(course.id),
    onSuccess: () => {
      // Right away, also when the list cannot be loaded again. Not as newer data, see `isUnconfirmed`.
      const queryKey = ['manage-courses'];
      queryClient.setQueryData<CourseSummary[]>(queryKey, (old) => old?.filter(({ id }) => id !== course.id), {
        updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt,
      });
      showSuccess('Đã xóa khóa học.');
      void refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể xóa khóa học.'),
  });

  return {
    isLocked: isChanging || isUnconfirmed(query),
    isRemoved: remove.isSuccess,
    publishLabel: course.status === 'Published' ? 'Chuyển về Nháp' : 'Xuất bản ngay',
    togglePublish: () => ifFree(() => publish.mutate()),
    askToSetVisibility: (visibility: CourseVisibility) =>
      ifFree(() => {
        if (window.confirm(visibilityQuestion(course, visibility))) setVisibility.mutate(visibility);
      }),
    askToRemove: () =>
      ifFree(() => {
        if (window.confirm(`Xóa khóa học "${course.title}"?${course.lessonCount > 0 ? CARDS_LOST : ''}${HOMEWORK_LOST}`)) remove.mutate();
      }),
  };
}
