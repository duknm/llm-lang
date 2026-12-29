// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, khung thẻ khóa học dùng chung cho người học và khu Quản lý

import type { ReactNode } from 'react';

export function CourseGrid({ children }: { children: ReactNode }) {
  return <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">{children}</ul>;
}

/**
 * The frame of a card. One link in it covers the whole card with `COVERS_CARD`; whatever else can be pressed needs
 * `ABOVE_COVER`. The card has no z-index of its own: a menu that opens in it must lie on top of the next cards.
 */
export function CourseCard({ labels, title, facts, children }: { labels: ReactNode; title: ReactNode; facts: string; children: ReactNode }) {
  return (
    <li className="relative flex min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-surface p-4 shadow-sm transition-colors hover:border-line-strong">
      <div className="flex flex-wrap items-center gap-1.5">{labels}</div>
      {title}
      <p className="break-words text-sm text-ink-muted">{facts}</p>
      {children}
    </li>
  );
}

export const COVERS_CARD = "after:absolute after:inset-0 after:rounded-xl after:content-['']";
export const ABOVE_COVER = 'relative z-[1]';
