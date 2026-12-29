// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm khung thứ ba (aside) cho trang soạn quiz; chia khung từ lg cho trang một người học
// 2026-12-29: tạo file, danh sách bên trái và nội dung của mục đang chọn bên phải

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Written out, because Tailwind only finds whole class names. */
const LEVELS = {
  md: {
    grid: 'md:grid md:min-h-0 md:flex-1 md:grid-cols-[16rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]',
    pane: 'md:overflow-y-auto',
    list: 'md:block md:border-r md:border-line',
    content: 'md:block',
  },
  // Below `lg` the content is the pane that scrolls, because the page is as high as the screen from `md` on.
  lg: {
    grid: 'md:flex md:min-h-0 md:flex-1 md:flex-col lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]',
    pane: 'md:overflow-y-auto',
    list: 'lg:block lg:border-r lg:border-line',
    content: 'md:min-h-0 md:flex-1 lg:block',
  },
};

/**
 * A list on the left and what is chosen in it on the right. From `from` each side scrolls on its own inside a page as
 * high as the screen: the route needs `handle={SPLIT_PAGE}`, and everything between it and here `md:flex md:min-h-0
 * md:flex-1 md:flex-col`. Below `from` only one side shows, and below `md` the page scrolls, so Back finds the place in
 * the list. `aside` is a third pane from `xl` on; below that it takes the place of the content while `isAsideOpen`.
 */
export function SplitView({
  from = 'md',
  list,
  listLabel,
  content,
  contentLabel,
  contentKey,
  isContentOpen,
  aside,
  asideLabel,
  isAsideOpen = false,
}: {
  from?: keyof typeof LEVELS;
  list: ReactNode;
  listLabel: string;
  content: ReactNode;
  contentLabel: string;
  /** Another one: the content starts at its top again. The list never moves. */
  contentKey: string;
  /** Which side a phone shows. */
  isContentOpen: boolean;
  aside?: ReactNode;
  asideLabel?: string;
  isAsideOpen?: boolean;
}) {
  const listRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    contentRef.current?.scrollTo?.(0, 0);
    asideRef.current?.scrollTo?.(0, 0);
  }, [contentKey]);

  // The side that went away may have had the focus, which would start again at the top of the page.
  useEffect(() => {
    const shown = !isContentOpen ? listRef : isAsideOpen ? asideRef : contentRef;
    for (const { current } of [listRef, contentRef, asideRef]) {
      if (current && getComputedStyle(current).display === 'none' && current.contains(document.activeElement)) {
        shown.current?.focus({ preventScroll: true });
      }
    }
  }, [isContentOpen, isAsideOpen]);

  const level = LEVELS[from];
  // `relative`: texts for screen readers are placed absolutely, and would make the page itself longer.
  const pane = cn('relative min-w-0 scroll-p-2 focus-visible:-outline-offset-2', level.pane);
  return (
    <div
      className={cn(
        level.grid,
        aside
          ? 'xl:grid-cols-[17rem_minmax(0,1.1fr)_minmax(0,1fr)]'
          : from === 'md' && 'xl:grid-cols-[21rem_minmax(0,1fr)]'
      )}
    >
      <section
        ref={listRef}
        aria-label={listLabel}
        tabIndex={-1}
        className={cn(pane, 'bg-surface', isContentOpen && 'hidden', level.list)}
      >
        {list}
      </section>
      {/* A tab stop, so that the arrow keys can scroll a long text. */}
      <section
        ref={contentRef}
        aria-label={contentLabel}
        tabIndex={0}
        className={cn(pane, !isContentOpen && 'hidden', level.content, isAsideOpen && 'hidden md:hidden xl:block')}
      >
        {content}
      </section>
      {aside && (
        <section
          ref={asideRef}
          aria-label={asideLabel}
          tabIndex={0}
          className={cn(pane, 'xl:block xl:border-l xl:border-line', !(isContentOpen && isAsideOpen) && 'hidden', isAsideOpen && 'md:block')}
        >
          {aside}
        </section>
      )}
    </div>
  );
}
