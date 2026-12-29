// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, cửa sổ thêm và sửa chương (tách từ ManagePage)

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { SaveCheck } from '@/components/manage/SaveCheck';
import { StatusText } from '@/components/StatusText';
import { Button, Input, Modal } from '@/components/ui/primitives';
import type { CourseContext } from '@/pages/manage/ManageCourseLayout';
import type { ChapterWithLessons } from '@/types/api';

/** Adds a chapter, or edits `chapter`. Mount it to open it. */
export function ChapterDialog({
  chapter,
  context: { course, courseQuery, isUnconfirmed, reloadIfUnconfirmed, refreshAll },
  onClose,
  onSaved,
}: {
  chapter?: ChapterWithLessons;
  context: CourseContext;
  onClose: () => void;
  /** Not called when the dialog is gone by then. */
  onSaved: (chapterId: string) => void;
}) {
  const [title, setTitle] = useState(chapter?.title ?? '');
  const [orderIndex, setOrderIndex] = useState(
    chapter?.orderIndex ?? Math.max(0, ...course.chapters.map((c) => c.orderIndex)) + 1
  );
  const save = useMutation({
    mutationFn: async () => {
      const input = { courseId: course.id, title: title.trim(), orderIndex };
      if (!chapter) return (await apiClient.createChapter(input)).id;
      await apiClient.updateChapter(chapter.id, input);
      return chapter.id;
    },
    onSuccess: () => void refreshAll(),
    onError: (error) => reloadIfUnconfirmed(error),
  });
  // Pressed again too early, it would add the same chapter twice.
  const isBlocked = !chapter && isUnconfirmed(courseQuery);

  return (
    <Modal
      open
      onClose={onClose}
      title={chapter ? 'Chỉnh sửa chương' : 'Thêm chương'}
      maxWidth="max-w-md"
      isBusy={save.isPending}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim() && !save.isPending && !isBlocked) save.mutate(undefined, { onSuccess: onSaved });
        }}
      >
        <label className="block space-y-1 text-sm">
          <span>Tên chương</span>
          <Input
            required
            className="h-11 md:h-9"
            placeholder="VD: Chương 1: Chào hỏi"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Thứ tự</span>
          <Input
            required
            type="number"
            min={1}
            className="h-11 md:h-9"
            value={orderIndex || ''}
            onChange={(e) => setOrderIndex(Number(e.target.value))}
          />
        </label>
        {save.error && (
          <StatusText tone="danger" role="alert">{getUserErrorMessage(save.error, 'Không thể lưu chương.')}</StatusText>
        )}
        {!chapter && (
          <SaveCheck error={save.error} isUnconfirmed={isBlocked} courseQuery={courseQuery}>
            {course.chapters.length > 0
              ? `Khóa học đang có: ${course.chapters.map((c) => c.title).join(', ')}. Nếu đã có chương vừa thêm thì đóng cửa sổ này.`
              : 'Khóa học chưa có chương nào, bạn có thể lưu lại.'}
          </SaveCheck>
        )}
        <div className="flex justify-end">
          <Button type="submit" className="h-11 md:h-9" disabled={!title.trim() || save.isPending || isBlocked}>
            {save.isPending ? 'Đang lưu...' : 'Lưu chương'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
