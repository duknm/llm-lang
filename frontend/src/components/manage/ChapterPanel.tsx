// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tên dài không đẩy nút "Thao tác khác" ra ngoài màn hình điện thoại
// 2026-12-29: lời báo đã xóa chương đi theo khi chuyển trang
// 2026-12-29: tạo file, chi tiết một chương ở tab Nội dung (tách từ ManagePage)

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '@/api/client';
import { EmptyCard } from '@/components/EmptyCard';
import { ChapterDialog } from '@/components/manage/ChapterDialog';
import { PopupMenu, popupItemClass } from '@/components/PopupMenu';
import { buttonClass } from '@/components/ui/primitives';
import { CARDS_LOST, KEEP_FEEDBACK } from '@/pages/manage/ManageArea';
import type { CourseContext } from '@/pages/manage/ManageCourseLayout';
import type { ChapterWithLessons } from '@/types/api';

export const MORE_BUTTON = buttonClass('ghost', 'md', 'h-11 w-11 shrink-0 px-0 md:h-9 md:w-9');

export function ChapterPanel({ chapter, context }: { chapter: ChapterWithLessons; context: CourseContext }) {
  const { courseQuery, isUnconfirmed, refreshAll, showSuccess, showWriteError } = context;
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);

  const remove = useMutation({
    mutationFn: () => apiClient.deleteChapter(chapter.id),
    onSuccess: () => {
      showSuccess('Đã xóa chương.');
      void refreshAll();
    },
    onError: (error) => showWriteError(error, 'Không thể xóa chương.'),
  });
  const askToRemove = () => {
    const question =
      chapter.lessons.length > 0
        ? `Xóa "${chapter.title}" và các bài học bên trong?${CARDS_LOST}`
        : `Xóa "${chapter.title}"?`;
    if (!window.confirm(question)) return;
    remove.mutate(undefined, { onSuccess: () => navigate({ search: '' }, { replace: true, state: KEEP_FEEDBACK }) });
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-xl font-bold text-ink">{chapter.title}</h2>
          <p className="text-sm text-ink-muted">{chapter.lessons.length} bài học</p>
        </div>
        <PopupMenu
          label="Thao tác khác với chương"
          trigger={<MoreHorizontal aria-hidden="true" className="h-5 w-5" />}
          triggerClassName={MORE_BUTTON}
        >
          <button type="button" onClick={() => setIsEditing(true)} className={popupItemClass()}>
            <Pencil aria-hidden="true" className="h-4 w-4" /> Sửa chương
          </button>
          <button
            type="button"
            disabled={remove.isPending || isUnconfirmed(courseQuery)}
            onClick={askToRemove}
            className={popupItemClass('text-danger hover:text-danger')}
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" /> Xóa chương
          </button>
        </PopupMenu>
      </div>

      {chapter.lessons.length === 0 ? (
        <EmptyCard>Chưa có bài học nào trong chương này.</EmptyCard>
      ) : (
        <ul className="border-t border-line">
          {chapter.lessons.map((lesson) => (
            <li key={lesson.id} className="border-b border-line">
              <Link
                to={`?lesson=${lesson.id}`}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm text-ink hover:bg-raised focus-visible:-outline-offset-2"
              >
                <span className="min-w-0 flex-1 break-words">{lesson.title}</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to={`?chapter=${chapter.id}&new=1`} className={buttonClass('primary', 'md', 'h-11 md:h-9')}>
        <Plus aria-hidden="true" className="h-4 w-4" /> Thêm bài học
      </Link>

      {isEditing && (
        <ChapterDialog
          chapter={chapter}
          context={context}
          onClose={() => setIsEditing(false)}
          onSaved={() => {
            setIsEditing(false);
            showSuccess('Đã lưu chương.');
          }}
        />
      )}
    </div>
  );
}
