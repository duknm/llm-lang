// LỊCH SỬ THAY ĐỔI
// 2026-12-29: lời báo mất ngay ở lần chuyển trang kế tiếp, trừ khi chính thao tác đó chuyển trang
// 2026-12-29: tạo file, phần dùng chung của mọi màn trong khu Quản lý (tách từ ManagePage)

import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigationType, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { ConnectionError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { removeOldDrafts } from '@/lib/authorDraft';
import { refreshCourseData } from '@/lib/courseCache';
import { cn } from '@/lib/utils';
import type { CourseSummary, Language } from '@/types/api';

export const CARDS_LOST = ' Nếu người học đã thêm từ trong đó vào Ôn tập, thẻ ôn cũng mất, không lấy lại được.';

/**
 * State for the `navigate` of an action that has just shown its message. Any other change of page takes the message away.
 */
export const KEEP_FEEDBACK = { keepsFeedback: true };

/** State for the `navigate` from the quiz editor to its lesson: the focus goes to the button that opened the editor. */
export const FROM_QUIZ = { isFromQuiz: true };

export interface Feedback {
  text: string;
  isError: boolean;
}

export interface ManageContext {
  coursesQuery: UseQueryResult<CourseSummary[]>;
  courses: CourseSummary[] | undefined;
  languagesQuery: UseQueryResult<Language[]>;
  languages: Language[];
  /**
   * A change got no answer, and this data is older than that. Pressing again too early would undo a publish that worked,
   * or add the same chapter or lesson twice.
   */
  isUnconfirmed: (query: UseQueryResult<unknown>) => boolean;
  /** Call it with the error of a change: without an answer, everything is loaded again. */
  reloadIfUnconfirmed: (error: unknown) => void;
  refreshAll: () => Promise<unknown>;
  showFeedback: (feedback: Feedback) => void;
  showSuccess: (text: string) => void;
  showWriteError: (error: unknown, fallback: string) => void;
}

export const useManage = () => useOutletContext<ManageContext>();

/**
 * Around every page for authors and Admins. Authors see their own courses, Admins all. What is known about the last
 * change lives here, so going to another tab does not unlock a button too early.
 */
export function ManageArea() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigationType = useNavigationType();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  /** When a change last got no answer. Until newer data arrives, nobody knows whether it was saved. */
  const [unconfirmedSince, setUnconfirmedSince] = useState(0);

  const languagesQuery = useQuery({ queryKey: ['languages'], queryFn: () => apiClient.getLanguages() });
  const coursesQuery = useQuery({ queryKey: ['manage-courses'], queryFn: () => apiClient.getManageCourses() });

  useEffect(removeOldDrafts, []);
  useEffect(() => {
    // Back and Forward find the state of then again, but the message is about something else by now.
    const { keepsFeedback } = (location.state ?? {}) as Partial<typeof KEEP_FEEDBACK>;
    if (!keepsFeedback || navigationType === 'POP') setFeedback(null);
  }, [location, navigationType]);

  const refreshAll = () => refreshCourseData(queryClient);
  const reloadIfUnconfirmed = (error: unknown) => {
    if (!(error instanceof ConnectionError)) return;
    setUnconfirmedSince(Date.now());
    void refreshAll();
  };

  const context: ManageContext = {
    coursesQuery,
    courses: shownData(coursesQuery),
    languagesQuery,
    languages: shownData(languagesQuery) ?? [],
    isUnconfirmed: (query) =>
      query.dataUpdatedAt < unconfirmedSince && !(isAccessLost(query.error) && query.errorUpdatedAt >= unconfirmedSince),
    reloadIfUnconfirmed,
    refreshAll,
    showFeedback: setFeedback,
    showSuccess: (text) => setFeedback({ text, isError: false }),
    showWriteError: (error, fallback) => {
      setFeedback({ text: getUserErrorMessage(error, fallback), isError: true });
      reloadIfUnconfirmed(error);
    },
  };

  return (
    <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
      {feedback && (
        // On a phone the page may be scrolled down to the button that was pressed.
        <div
          className={cn(
            'sticky top-[calc(var(--notice-height)+var(--header-height))] z-30 flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-sm sm:px-6',
            feedback.isError ? 'border-danger-line bg-danger-soft text-danger' : 'border-success-line bg-success-soft text-success'
          )}
        >
          <StatusText tone={feedback.isError ? 'danger' : 'success'} role={feedback.isError ? 'alert' : 'status'}>
            {feedback.text}
          </StatusText>
          <button onClick={() => setFeedback(null)} className="min-h-11 shrink-0 px-2 text-xs font-bold underline md:min-h-8">
            Đóng
          </button>
        </div>
      )}
      <Outlet context={context} />
    </div>
  );
}
