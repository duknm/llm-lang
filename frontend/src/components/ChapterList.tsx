// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, danh sách chương bên trái trang khóa học

import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { scrollIntoPane } from '@/lib/scrollPane';
import { cn } from '@/lib/utils';
import type { CourseDetail } from '@/types/api';

/** The chapters of a course for a learner, to choose whose lessons are shown next to them. */
export function ChapterList({ course, shownId, nextId, hasProgress }: {
  course: CourseDetail;
  shownId: string | undefined;
  /** The chapter of the lesson to go on with. */
  nextId: string | undefined;
  /** False for someone who cannot open the lessons. */
  hasProgress: boolean;
}) {
  const topRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = listRef.current?.querySelector('[aria-current]');
    if (row) scrollIntoPane(row, topRef.current!);
  }, [shownId]);

  return (
    <>
      <h2
        ref={topRef}
        className="border-b border-line bg-surface px-4 py-3 text-sm font-semibold text-ink md:sticky md:top-0 md:z-10"
      >
        Nội dung khóa học{' '}
        <span className="block text-xs font-normal text-ink-muted">
          {course.chapterCount} chương · {course.lessonCount} bài học
        </span>
      </h2>
      <ul ref={listRef} className="space-y-0.5 p-2">
        {course.chapters.map(({ id, title, lessons }) => {
          const doneCount = lessons.filter((lesson) => lesson.isCompleted).length;
          const isDone = lessons.length > 0 && doneCount === lessons.length;
          const isShown = id === shownId;
          return (
            <li key={id}>
              <Link
                to={`?chapter=${id}`}
                aria-current={isShown || undefined}
                className={cn(
                  // The margin keeps a focused row clear of the heading, which stays in place above.
                  'flex min-h-11 items-center gap-2 rounded-lg px-2.5 py-2 text-sm focus-visible:-outline-offset-2 md:scroll-mt-20',
                  isShown ? 'bg-accent-soft text-accent-text' : 'text-ink hover:bg-raised'
                )}
              >
                <span className="min-w-0 flex-1 break-words font-semibold">
                  {title}{' '}
                  <span className={cn('block text-xs font-normal', !isShown && 'text-ink-muted')}>
                    {hasProgress && lessons.length > 0 ? `${doneCount}/${lessons.length} bài` : `${lessons.length} bài`}
                    {id === nextId && ' · Đang học'}
                  </span>
                </span>
                {isDone && (
                  <>
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-success" />
                    <span className="sr-only">Đã xong</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
