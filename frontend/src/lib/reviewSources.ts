// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, tách hai query nguồn thẻ ôn từ ReviewPage để trang chủ dùng chung

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { localDay } from '@/lib/utils';

/**
 * Where review cards come from, with how many are due today. "Today" is the learner's local day. Loaded again on every
 * visit: reviewing and adding words change the numbers.
 */
export function useReviewSources(userId: string | undefined) {
  const day = localDay(new Date());
  const lists = useQuery({
    queryKey: ['word-lists', userId, day.start.toISOString()],
    queryFn: () => apiClient.getWordLists(day.end),
    refetchOnMount: 'always',
  });
  const courses = useQuery({
    queryKey: ['review-courses', userId, day.start.toISOString()],
    queryFn: () => apiClient.getReviewCourses(day.end),
    refetchOnMount: 'always',
  });
  return { lists, courses };
}
