// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, mục lục khóa học gập theo chương, dùng ở trang bài học và trang khóa học

import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, Circle, Lock, Video } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChapterWithLessons } from '@/types/api';

/** The chapters of a course. Only the chapter of the current lesson starts open, or the first one without any. */
export function CourseOutline({
  chapters,
  openLessonId,
  nextLessonId,
  noAccessReason,
  onNavigate,
}: {
  chapters: ChapterWithLessons[];
  /** The lesson on screen. */
  openLessonId?: string;
  /** The lesson to go on with, on a page that shows no lesson. */
  nextLessonId?: string;
  /** Why no lesson can be opened at all, e.g. not enrolled. */
  noAccessReason?: string;
  onNavigate?: () => void;
}) {
  const currentRef = useRef<HTMLAnchorElement>(null);
  const currentId = openLessonId ?? nextLessonId;
  const currentChapter = chapters.find((chapter) => chapter.lessons.some((lesson) => lesson.id === currentId)) ?? chapters[0];

  // Among 60 lessons the open one would be out of sight. Moves only the box around the outline, never the page.
  useEffect(() => {
    const row = currentRef.current;
    const box = openLessonId && row?.closest('.scroll-box');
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
                {noAccessReason || chapter.lessons.length === 0
                  ? `${chapter.lessons.length} bài`
                  : `${doneCount}/${chapter.lessons.length} bài`}
              </span>
            </summary>

            <ul className="space-y-0.5 px-1.5 pb-2">
              {chapter.lessons.map((lesson) => {
                const isOpen = lesson.id === openLessonId;
                const isNext = lesson.id === nextLessonId;
                const lockReason = noAccessReason ?? (lesson.isLocked && !isOpen ? 'Xong bài trước để mở' : null);
                const rowClass = 'flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm';
                const Icon = lesson.isCompleted ? CheckCircle2 : lockReason ? Lock : Circle;
                const content = (
                  <>
                    <Icon
                      aria-hidden="true"
                      className={cn('h-4 w-4 shrink-0', lesson.isCompleted ? 'text-success' : 'text-ink-muted')}
                    />
                    <span className="min-w-0 flex-1 break-words">
                      {lesson.title}
                      {lesson.isCompleted && <span className="sr-only"> (đã xong)</span>}
                      {lockReason && <span className="block text-xs text-ink-muted">{lockReason}</span>}
                    </span>
                    {lesson.videoUrl && (
                      <span className="shrink-0 text-ink-muted" title="Có video bài giảng">
                        <Video aria-hidden="true" className="h-4 w-4" />
                        <span className="sr-only">Có video bài giảng</span>
                      </span>
                    )}
                  </>
                );

                return (
                  <li key={lesson.id}>
                    {lockReason ? (
                      <div className={cn(rowClass, 'text-ink-muted')}>{content}</div>
                    ) : (
                      <Link
                        ref={isOpen ? currentRef : undefined}
                        to={`/lessons/${lesson.id}`}
                        aria-current={isOpen ? 'page' : undefined}
                        onClick={onNavigate}
                        className={cn(
                          rowClass,
                          'transition-colors focus-visible:-outline-offset-2',
                          isOpen || isNext
                            ? 'bg-accent-soft font-semibold text-accent-text'
                            : 'font-medium text-ink-soft hover:bg-raised'
                        )}
                      >
                        {content}
                        {isNext && <span className="shrink-0 text-xs">Đang học</span>}
                      </Link>
                    )}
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
