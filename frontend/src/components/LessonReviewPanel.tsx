// LỊCH SỬ THAY ĐỔI
// 2026-12-30: sửa câu của khóa không gắn ngôn ngữ
// 2026-12-28: nút trên điện thoại cao ít nhất 44px
// 2026-12-24: tạo file

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { QueryStatus } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { localDay } from '@/lib/utils';
import type { LessonReviewStatus } from '@/types/api';

function roomMessage(status: LessonReviewStatus): string {
  if (status.startedCount >= status.wordCount) return 'Bạn đã thêm hết từ của bài này.';
  const room = status.dailyLimit - status.newCardsToday;
  return room > 0
    ? `Hôm nay còn thêm được ${room} từ mới.`
    : `Hôm nay bạn đã thêm đủ ${status.dailyLimit} từ mới. Hãy quay lại vào ngày mai.`;
}

/** Adds the words of a lesson to the learner's review cards, a few new ones each day. */
export function LessonReviewPanel({ lessonId, hasLanguage }: { lessonId: string; hasLanguage: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['lesson-reviews', lessonId, user?.id, localDay(new Date()).start.toISOString()];

  const status = useQuery({
    queryKey,
    queryFn: () => apiClient.getLessonReviews(lessonId, localDay(new Date()).start),
    // Words added elsewhere use up the same daily limit.
    refetchOnMount: 'always',
  });

  const add = useMutation({
    mutationFn: () => apiClient.addLessonReviews(lessonId, localDay(new Date()).start),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKey, result);
      // Also while the review page is closed, so that it opens with the new numbers.
      void queryClient.invalidateQueries({ queryKey: ['review-courses'], refetchType: 'all' });
    },
    // The cards may exist even though the answer was lost.
    onError: () => queryClient.invalidateQueries({ queryKey: ['lesson-reviews', lessonId] }),
  });

  // An older API does not have this yet: the lesson works without it.
  if (isAccessLost(status.error)) return null;

  const { data } = status;
  const canAdd = hasLanguage && data && data.startedCount < data.wordCount && data.newCardsToday < data.dailyLimit;

  return (
    <section aria-label="Ôn tập từ của bài" className="space-y-3 rounded-xl border border-line bg-raised p-4 text-sm">
      <QueryStatus query={status} loading="Đang xem từ nào đã có trong Ôn tập..." fallback="Không tải được số từ đã thêm." />
      {data && (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-ink">
              Đã thêm {data.startedCount}/{data.wordCount} từ vào Ôn tập
            </p>
            <p className="text-ink-soft">
              {hasLanguage
                ? roomMessage(data)
                : 'Khóa học này không gắn ngôn ngữ nên không thêm từ vào Ôn tập được. Muốn thêm thì tác giả cần chọn ngôn ngữ cho khóa học.'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {data.startedCount > 0 && (
              <Link to="/review" className="font-semibold text-accent-text hover:underline">
                Mở trang Ôn tập
              </Link>
            )}
            <Button className="h-11 md:h-9" disabled={!canAdd || add.isPending} onClick={() => add.mutate()}>
              <Layers className="w-4 h-4" /> {add.isPending ? 'Đang thêm...' : 'Thêm vào Ôn tập'}
            </Button>
          </div>
        </div>
      )}
      {add.data && add.data.addedCount > 0 && (
        <StatusText tone="success" role="status">
          Đã thêm {add.data.addedCount} từ mới.
        </StatusText>
      )}
      {add.error && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(add.error, 'Không thêm được từ mới. Vui lòng thử lại.')}
        </StatusText>
      )}
    </section>
  );
}
