// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/primitives';

/** The only header of the quiz page: which lesson it is, the clock if there is one, and the way out. */
export function QuizTopBar({ title, onExit, children }: { title: string; onExit?: () => void; children?: ReactNode }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-1.5 sm:px-6">
      <h1 className="min-w-0 flex-1 truncate font-semibold text-ink">{title}</h1>
      {children}
      {onExit && (
        <Button type="button" variant="ghost" className="h-11 px-3" onClick={onExit}>
          Thoát
        </Button>
      )}
    </header>
  );
}
