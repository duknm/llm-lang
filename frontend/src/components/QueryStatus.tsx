// LỊCH SỬ THAY ĐỔI
// 2026-12-24: màu theo vai trò, câu báo lỗi có icon
// 2026-12-24: thêm shownData; 403 và 404 không còn báo đang hiện dữ liệu cũ
// 2026-12-23: tạo file

import type { UseQueryResult } from '@tanstack/react-query';
import { getUserErrorMessage, isAccessLost, isEndpointUnavailableError } from '@/api/client';
import { StatusText } from '@/components/StatusText';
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
      <p role="status" className="py-6 text-center text-sm text-ink-muted">
        {loading}
      </p>
    );
  }
  if (!query.error) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-sm">
      <StatusText tone="danger" role="alert" className="min-w-0">
        {shownData(query) !== undefined && 'Chưa cập nhật được, đang hiện dữ liệu tải lần trước. '}
        {getUserErrorMessage(query.error, fallback, notFound)}
      </StatusText>
      {/* Asking again for something that does not exist would not help. */}
      {!isEndpointUnavailableError(query.error) && (
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          Tải lại
        </Button>
      )}
    </div>
  );
}
