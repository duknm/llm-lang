// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, tách từ QuizAttempt để phiên làm lại câu sai dùng chung

import { useEffect, useRef } from 'react';

/**
 * Moves the page and the focus to a question inside `QuizPanes`. On a low screen passage and question scroll together: a
 * new passage comes first, then only its questions.
 */
export function useShowQuestion() {
  const shownPassageId = useRef<string | null>(null);
  // In development React runs every effect twice at first, and the second time the passage would not be new any more.
  useEffect(() => () => void (shownPassageId.current = null), []);

  /** `focused` is `target` itself or something in it. */
  return (target: HTMLElement, passageId: string | null, focused: HTMLElement = target) => {
    if (shownPassageId.current === passageId) target.scrollIntoView({ block: 'start' });
    shownPassageId.current = passageId;
    focused.focus({ preventScroll: true });
  };
}
