// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file, thẻ báo danh sách trống, có thể kèm mèo

import type { ReactNode } from 'react';
import { Cat } from '@/components/Cat';
import type { CatPose } from '@/components/Cat';
import { Card } from '@/components/ui/primitives';

/** Shown instead of an empty list. One cat per page is enough: leave `pose` out for the others. */
export function EmptyCard({ pose, children }: { pose?: CatPose; children: ReactNode }) {
  return (
    <Card className="p-8 text-center text-sm text-ink-muted">
      {pose && <Cat pose={pose} className="mx-auto mb-3" />}
      {children}
    </Card>
  );
}
