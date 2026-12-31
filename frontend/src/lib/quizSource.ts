// LỊCH SỬ THAY ĐỔI
// 2026-12-31: thêm fillsMistakeBook
// 2026-12-29: tạo file, nơi chứa quiz mà trang làm bài đang mở: bài học hoặc bài về nhà

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConnectionError, getUserErrorMessage } from '@/api/client';
import type { Quiz, QuizAttemptResult, SubmitQuizAnswer } from '@/types/api';

/** The due time of homework, when it ends an attempt that is under way. */
export interface QuizClosing {
  /** By the clock of this device, in milliseconds like Date.now(). */
  at: number;
  /** The same for as long as nobody changes it, however often `at` is worked out again. */
  dueAt: number;
  /** For someone who still has hours: "Hạn nộp 21:00 Thứ Năm". */
  text: string;
}

/** A quiz to take, and what differs between the one of a lesson and that of homework. */
export interface QuizSource {
  /** Unique among all of them: it names the draft, the loaded questions and the submissions. */
  id: string;
  title: string;
  /** Above the start screen. */
  heading: string;
  load: () => Promise<Quiz>;
  submit: (answers: SubmitQuizAnswer[], clientId: string) => Promise<QuizAttemptResult>;
  closing: QuizClosing | null;
  /** What else to know before the clock starts. */
  startNote?: string;
  /** Homework that is gone may come back, with a new due time or a new class. The draft waits for that. */
  keepsDraftWhenGone: boolean;
  /** Whether "Làm lại" may be offered after an attempt. */
  canRestart: boolean;
  /** Wrong answers go into the learner's book of mistakes, which the result then says. */
  fillsMistakeBook: boolean;
  backLabel: string;
  /** Where to go after passing. */
  next: { label: string; to: string } | null;
}

/** Of every submission, so that the page before the quiz can follow the one that is still on its way. */
export const submitQuizKey = (quizId: string) => ['submit-quiz', quizId];
/** After a lost answer it can simply be sent again: the code of the attempt keeps it from counting twice. */
export const submitErrorText = (error: unknown, fallback: string) =>
  error instanceof ConnectionError ? 'Không nhận được phản hồi từ máy chủ. Hãy thử nộp lại.' : getUserErrorMessage(error, fallback);
/** Of the loaded questions. */
export const quizKey = (quizId: string) => ['lesson-quiz', quizId];

/**
 * For a page that is about to open a quiz. True when the learner left while an attempt was being sent, and then came
 * back: starting over or resuming could send it twice. Submissions that failed are old news from here on.
 */
export function useSubmissionNews(quizId: string): boolean {
  const queryClient = useQueryClient();
  const [isBeingSent] = useState(() => queryClient.isMutating({ mutationKey: submitQuizKey(quizId) }) > 0);
  useEffect(() => {
    const cache = queryClient.getMutationCache();
    cache.findAll({ mutationKey: submitQuizKey(quizId), status: 'error' }).forEach((failed) => cache.remove(failed));
  }, []);
  return isBeingSent;
}
