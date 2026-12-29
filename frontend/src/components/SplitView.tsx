// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, danh sách bên trái và nội dung của mục đang chọn bên phải

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A list on the left and what is chosen in it on the right. From `md` each side scrolls on its own inside a page as high
 * as the screen: the route needs `handle={SPLIT_PAGE}`, and everything between it and here `md:flex md:min-h-0
 * md:flex-1 md:flex-col`. Below `md` only one side shows and the page scrolls, so Back finds the place in the list.
 */
export function SplitView({
  list,
  listLabel,
  content,
  contentLabel,
  contentKey,
  isContentOpen,
}: {
  list: ReactNode;
  listLabel: string;
  content: ReactNode;
  contentLabel: string;
  /** Another one: the content starts at its top again. The list never moves. */
  contentKey: string;
  /** Which side a phone shows. */
  isContentOpen: boolean;
}) {
  const listRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    contentRef.current?.scrollTo?.(0, 0);
  }, [contentKey]);

  // The side that went away on a phone may have had the focus, which would start again at the top of the page.
  useEffect(() => {
    const [shown, hidden] = isContentOpen ? [contentRef, listRef] : [listRef, contentRef];
    if (hidden.current && getComputedStyle(hidden.current).display === 'none' && hidden.current.contains(document.activeElement)) {
      shown.current?.focus({ preventScroll: true });
    }
  }, [isContentOpen]);

  // `relative`: texts for screen readers are placed absolutely, and would make the page itself longer.
  const pane = 'relative min-w-0 scroll-p-2 focus-visible:-outline-offset-2 md:overflow-y-auto';
  return (
    <div className="md:grid md:min-h-0 md:flex-1 md:grid-cols-[16rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
      <section
        ref={listRef}
        aria-label={listLabel}
        tabIndex={-1}
        className={cn(pane, 'bg-surface md:block md:border-r md:border-line', isContentOpen && 'hidden')}
      >
        {list}
      </section>
      {/* A tab stop, so that the arrow keys can scroll a long text. */}
      <section
        ref={contentRef}
        aria-label={contentLabel}
        tabIndex={0}
        className={cn(pane, 'md:block', !isContentOpen && 'hidden')}
      >
        {content}
      </section>
    </div>
  );
}
