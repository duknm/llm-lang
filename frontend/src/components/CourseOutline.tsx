// LỊCH SỬ THAY ĐỔI
// 2026-12-29: chỉ còn dùng ở trang bài học; dòng bài học tách ra LessonRow
// 2026-12-28: tạo file, mục lục khóa học gập theo chương, dùng ở trang bài học và trang khóa học

import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { LessonRow } from '@/components/LessonRow';
import type { ChapterWithLessons } from '@/types/api';

/** The chapters of a course, next to one of its lessons. Only the chapter of that lesson starts open. */
export function CourseOutline({
  chapters,
  openLessonId,
  onNavigate,
}: {
  chapters: ChapterWithLessons[];
  /** The lesson on screen. */
  openLessonId: string;
  onNavigate?: () => void;
}) {
  const currentRef = useRef<HTMLAnchorElement>(null);
  const currentChapter = chapters.find((chapter) => chapter.lessons.some((lesson) => lesson.id === openLessonId)) ?? chapters[0];

  // Among 60 lessons the open one would be out of sight. Moves only the box around the outline, never the page.
  useEffect(() => {
    const row = currentRef.current;
    const box = row?.closest('.scroll-box');
    if (!row || !box) return;
    const rowArea = row.getBoundingClientRect();
    const boxArea = box.getBoundingClientRect();
    box.scrollTop += rowArea.top - boxArea.top - (boxArea.height - rowArea.height) / 2;
  }, [openLessonId]);

  return (
    <div className="divide-y divide-line">
      {chapters.map((chapter) => {
        const doneCount = chapter.lessons.filter((lesson) => lesson.isCompleted).length;
        return (
          // The browser keeps what the learner opened or closed: `open` is only set again when the current chapter changes.
          <details key={chapter.id} open={chapter === currentChapter} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2.5 hover:bg-raised focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
              <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-90"
              />
              <h3 className="min-w-0 flex-1 break-words text-sm font-semibold text-ink">{chapter.title}</h3>
              <span className="shrink-0 text-xs text-ink-muted">
                {chapter.lessons.length === 0 ? '0 bài' : `${doneCount}/${chapter.lessons.length} bài`}
              </span>
            </summary>

            <ul className="space-y-0.5 px-1.5 pb-2">
              {chapter.lessons.map((lesson) => {
                const isOpen = lesson.id === openLessonId;
                return (
                  <li key={lesson.id}>
                    <LessonRow
                      ref={isOpen ? currentRef : undefined}
                      lesson={lesson}
                      lockReason={lesson.isLocked && !isOpen ? 'Xong bài trước để mở' : null}
                      isOpen={isOpen}
                      onNavigate={onNavigate}
                    />
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
