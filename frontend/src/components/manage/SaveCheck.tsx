// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, kiểm tra lại sau khi thêm chương hoặc bài mà mất phản hồi (tách từ ManagePage)

import type { UseQueryResult } from '@tanstack/react-query';
import { ConnectionError } from '@/api/client';
import { QueryStatus } from '@/components/QueryStatus';

/**
 * Shown below a form that adds something, after its save got no answer: it may be there already. First while the course
 * is loaded again, then with what is there now.
 */
export function SaveCheck({
  error,
  isUnconfirmed,
  courseQuery,
  children,
}: {
  error: unknown;
  /** Saving must be locked meanwhile. */
  isUnconfirmed: boolean;
  courseQuery: UseQueryResult<unknown>;
  /** What there is now. */
  children: string;
}) {
  if (isUnconfirmed) {
    return courseQuery.error ? (
      <QueryStatus query={courseQuery} loading="" fallback="Không tải lại được nội dung khóa học." />
    ) : (
      <p role="status" className="text-sm text-ink-soft">Đang tải lại nội dung khóa học để kiểm tra...</p>
    );
  }
  return error instanceof ConnectionError ? (
    <p role="status" className="break-words text-sm text-ink-soft">{children}</p>
  ) : null;
}
