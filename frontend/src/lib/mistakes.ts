// LỊCH SỬ THAY ĐỔI
// 2027-01-01: waitsUntil chỉ xét lúc tải, vì trang tải lại khi tới giờ
// 2026-12-31: tạo file, dữ liệu và chữ của Sổ câu sai

import { useQuery } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { deviceTime, formatDue } from '@/lib/assignments';
import type { MistakeItem, Mistakes } from '@/types/api';

/** `enabled: false` only looks at what another part of the page has loaded. */
export const useMistakes = (enabled = true) =>
  useQuery({ queryKey: ['mistakes'], queryFn: () => apiClient.getMistakes(), enabled });

export const useMistakesSummary = (enabled = true) =>
  useQuery({ queryKey: ['mistakes-summary'], queryFn: () => apiClient.getMistakesSummary(), enabled });

/** After every answer that was graded. Not the questions of a session under way: those must stay as they are. */
export function refreshMistakes(queryClient: QueryClient) {
  for (const key of ['mistakes', 'mistakes-summary']) void queryClient.invalidateQueries({ queryKey: [key] });
}

/**
 * When the question can be answered again, by the clock of this device. Null when it did not have to wait at the time the
 * book was loaded, like in its counts.
 */
export function waitsUntil({ retryAt }: Pick<MistakeItem, 'retryAt'>, book: Pick<Mistakes, 'serverNow'>, loadedAt: number) {
  const at = retryAt === null ? null : deviceTime(retryAt, book, loadedAt);
  return at !== null && at > loadedAt ? at : null;
}

/** "20:30", with the day when it is not today. */
export function timeText(at: number): string {
  const text = formatDue(new Date(at).toISOString());
  return new Date(at).toDateString() === new Date().toDateString() ? text.split(' ')[0] : text;
}
