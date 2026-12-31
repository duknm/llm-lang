// LỊCH SỬ THAY ĐỔI
// 2026-12-31: kết quả quiz dẫn tới Sổ câu sai; nộp xong thì làm mới sổ
// 2026-12-30: thêm lessonQuizSource
// 2026-12-28: bấm đúp nút thoát chỉ lùi một trang
// 2026-12-28: tạo file, phần dùng chung của trang bài học và trang làm quiz

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { refreshMistakes } from '@/lib/mistakes';
import type { QuizSource } from '@/lib/quizSource';
import type { LessonDetail, UserRole } from '@/types/api';

export const lessonQuizSource = (
  lesson: Pick<LessonDetail, 'id' | 'title' | 'courseSlug' | 'nextLessonId'>,
  role: UserRole | undefined
): QuizSource => ({
  id: lesson.id,
  title: lesson.title,
  heading: 'Quiz cuối bài',
  load: () => apiClient.getLessonQuiz(lesson.id),
  submit: (answers, clientId) => apiClient.submitQuiz(lesson.id, answers, clientId),
  closing: null,
  keepsDraftWhenGone: false,
  canRestart: true,
  // Not for the owner of the course, and who that is the lesson does not say.
  fillsMistakeBook: role === 'Learner',
  backLabel: 'Về bài học',
  next: lesson.nextLessonId
    ? { label: 'Bài tiếp theo', to: `/lessons/${lesson.nextLessonId}` }
    : { label: 'Về khóa học', to: `/courses/${lesson.courseSlug}` },
});

/** State of a link to a quiz: leaving the quiz then goes back to the same place in the page before it. */
export const FROM_QUIZ_LINK = { isFromLink: true };

/** Leads from a lesson to its quiz. */
export const quizLink = (lessonId: string) => ({ to: `/lessons/${lessonId}/quiz`, state: FROM_QUIZ_LINK });

/** Back to `page`, which leads to the quiz, also when the quiz was opened by its address. */
export function useLeaveQuiz(page: string) {
  const navigate = useNavigate();
  const location = useLocation();
  const isGoingBack = useRef(false);
  useEffect(() => {
    isGoingBack.current = false;
  }, [location]);
  return () => {
    if (!location.state?.isFromLink) return navigate(page, { replace: true });
    // Going back takes a moment: a second click must not go back twice.
    if (isGoingBack.current) return;
    isGoingBack.current = true;
    navigate(-1);
  };
}

/** Loads again what depends on the progress in a lesson. Also works after its page has closed. */
export function useLessonRefresh(lessonId: string) {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [['lesson', lessonId], ['course'], ['courses'], ['my-profile']]) {
      void queryClient.invalidateQueries({ queryKey });
    }
    refreshMistakes(queryClient);
  };
}
