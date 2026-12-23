// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm shownData; 403 và 404 không còn báo đang hiện dữ liệu cũ
// 2026-12-23: tạo file

import type { UseQueryResult } from '@tanstack/react-query';
import { getUserErrorMessage, isAccessLost, isEndpointUnavailableError } from '@/api/client';
import { Button } from '@/components/ui/primitives';

/** The data to show next to a `QueryStatus`: what was loaded last, unless it is gone or no longer allowed. */
export function shownData<T>(query: UseQueryResult<T>): T | undefined {
  return isAccessLost(query.error) ? undefined : query.data;
}

/**
 * Loading and error states of a query. Show it above the data (see `shownData`), not instead of it: when a refresh in
 * the background fails, the data already loaded stays on screen.
 */
export function QueryStatus({
  query,
  loading,
  fallback,
  notFound,
}: {
  query: UseQueryResult<unknown>;
  loading: string;
  /** Used when the error has no message of its own. */
  fallback: string;
  notFound?: string;
}) {
  if (query.isPending) {
    return (
      <p role="status" className="py-6 text-center text-sm text-slate-500">
        {loading}
      </p>
    );
  }
  if (!query.error) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-4 text-sm">
      <p role="alert" className="min-w-0 break-words text-rose-700 dark:text-rose-300">
        {shownData(query) !== undefined && 'Chưa cập nhật được, đang hiện dữ liệu tải lần trước. '}
        {getUserErrorMessage(query.error, fallback, notFound)}
      </p>
      {/* Asking again for something that does not exist would not help. */}
      {!isEndpointUnavailableError(query.error) && (
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          Tải lại
        </Button>
      )}
    </div>
  );
}
