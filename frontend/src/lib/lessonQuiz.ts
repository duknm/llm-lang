// LỊCH SỬ THAY ĐỔI
// 2026-12-28: bấm đúp nút thoát chỉ lùi một trang
// 2026-12-28: tạo file, phần dùng chung của trang bài học và trang làm quiz

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';

/** Of every submission, so that the lesson can follow the one that is still on its way. */
export const submitQuizKey = (lessonId: string) => ['submit-quiz', lessonId];

/** Leads from a lesson to its quiz. Leaving the quiz then goes back to the same place in the lesson. */
export const quizLink = (lessonId: string) => ({ to: `/lessons/${lessonId}/quiz`, state: { fromLesson: true } });

/** Back to the lesson, also when the quiz was opened by its address. */
export function useLeaveQuiz(lessonId: string) {
  const navigate = useNavigate();
  const location = useLocation();
  const isGoingBack = useRef(false);
  useEffect(() => {
    isGoingBack.current = false;
  }, [location]);
  return () => {
    if (!location.state?.fromLesson) return navigate(`/lessons/${lessonId}`, { replace: true });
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
  };
}
