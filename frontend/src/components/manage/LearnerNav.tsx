// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nút người trước, người sau nhận cả danh sách người đã làm một bài
// 2026-12-29: tạo file, danh sách lớp bên trái và nút người trước, người sau của trang một người học

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { QueryStatus } from '@/components/QueryStatus';
import { Button, Input } from '@/components/ui/primitives';
import { scrollIntoPane } from '@/lib/scrollPane';
import { cn, searchText } from '@/lib/utils';
import type { CourseLearnerProgress, CourseLearners } from '@/types/api';

/** The class in the order of its table, to go to another learner. */
export function LearnerNavList({ query, learners, userId, linkOf }: {
  query: UseQueryResult<CourseLearners>;
  /** Sorted. */
  learners: CourseLearnerProgress[] | undefined;
  /** Who is shown. */
  userId: string;
  linkOf: (userId: string) => string;
}) {
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const isLoaded = Boolean(learners);
  useEffect(() => {
    const row = listRef.current?.querySelector('[aria-current]');
    if (row) scrollIntoPane(row, searchRef.current!);
  }, [userId, isLoaded]);

  const wanted = searchText(search.trim());
  const found = learners?.filter((learner) => searchText(`${learner.displayName}\n${learner.email}`).includes(wanted));

  return (
    <div>
      <div ref={searchRef} className="sticky top-0 z-10 border-b border-line bg-surface p-3">
        <Input
          type="search"
          aria-label="Tìm người học"
          placeholder="Tìm tên hoặc email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="p-2">
        <QueryStatus query={query} loading="Đang tải danh sách lớp..." fallback="Không tải được danh sách lớp." />
        <p role="status" className={cn('text-sm text-ink-muted', found?.length === 0 && 'px-2 py-4 text-center')}>
          {found?.length === 0 && 'Không có ai khớp.'}
        </p>
        <ul ref={listRef} className="space-y-0.5">
          {found?.map((learner) => {
            const isShown = learner.userId === userId;
            return (
              <li key={learner.userId}>
                <Link
                  to={linkOf(learner.userId)}
                  aria-current={isShown ? 'page' : undefined}
                  className={cn(
                    // The margin keeps a focused row clear of the search box.
                    'flex min-h-9 scroll-mt-16 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm focus-visible:-outline-offset-2',
                    isShown ? 'bg-accent-soft font-semibold text-accent-text' : 'text-ink-soft hover:bg-raised hover:text-ink'
                  )}
                >
                  <span className="min-w-0 flex-1 break-words">{learner.displayName}</span>{' '}
                  <span className="shrink-0 text-xs font-normal tabular-nums text-ink-muted">{learner.progressPercent}%</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {query.data && learners && query.data.total > learners.length && (
        <p className="px-4 pb-4 text-xs text-ink-muted">
          Đang hiện {learners.length}/{query.data.total} người.
        </p>
      )}
    </div>
  );
}

/** To the learners next to this one. They stay on the page when another learner comes up, and keep the focus. */
export function LearnerSteps({ learners, userId, onOpen }: {
  /** Sorted. */
  learners: Pick<CourseLearnerProgress, 'userId' | 'displayName'>[] | undefined;
  userId: string;
  onOpen: (userId: string) => void;
}) {
  const index = learners?.findIndex((learner) => learner.userId === userId) ?? -1;
  // Not loaded yet, or not in the part of a big class that is.
  if (!learners || index < 0) return null;
  return (
    <div className="flex gap-2">
      {([-1, 1] as const).map((offset) => {
        const next = learners[index + offset];
        return (
          // Not `disabled`: at the end of the class the keyboard would lose its place.
          <Button
            key={offset}
            variant="outline"
            aria-disabled={!next}
            title={next?.displayName}
            className="h-11 px-3 aria-disabled:opacity-50 md:h-9"
            onClick={() => next && onOpen(next.userId)}
          >
            {offset < 0 && <ChevronLeft aria-hidden="true" className="h-4 w-4" />}
            {offset < 0 ? 'Người trước' : 'Người sau'}
            {offset > 0 && <ChevronRight aria-hidden="true" className="h-4 w-4" />}
          </Button>
        );
      })}
    </div>
  );
}
