// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, khung "Bài cần nộp" ở trang chủ

import { isEndpointUnavailableError } from '@/api/client';
import { AssignmentCards } from '@/components/AssignmentCards';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { changesOf, isToDo, useMyAssignments, useNow, useReloadAt } from '@/lib/assignments';

/** Homework that can still be submitted, first due first. Nothing at all when there is none, or with an older API. */
export function AssignmentsToDo() {
  const query = useMyAssignments();
  const now = useNow();
  const loadedAt = query.dataUpdatedAt;
  const all = shownData(query) ?? [];
  useReloadAt(query, all.flatMap((assignment) => changesOf(assignment, loadedAt)));

  const toDo = all.filter(isToDo);
  const hasError = Boolean(query.error) && !isEndpointUnavailableError(query.error);
  if (toDo.length === 0 && !hasError) return null;
  return (
    <section aria-labelledby="to-do-heading" className="space-y-3">
      <h2 id="to-do-heading" className="text-lg font-bold text-ink">
        Bài cần nộp{toDo.length > 0 && ` (${toDo.length})`}
      </h2>
      {hasError && <QueryStatus query={query} loading="" fallback="Không tải được bài cần nộp." />}
      {toDo.length > 0 && <AssignmentCards assignments={toDo} loadedAt={loadedAt} now={now} hasCourse />}
    </section>
  );
}
