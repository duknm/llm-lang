// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, mở trang soạn quiz trong App và bấm vào danh sách câu, dùng chung cho các file test

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRoute } from '@/test/fakeApi';
import type { Language, ManageQuiz, UpsertQuizInput } from '@/types/api';

export const QUIZ_API = '/api/manage/lessons/l-1/quiz';
export const LESSON_URL = '/manage/courses/c-1?lesson=l-1&tab=quiz';
export const QUIZ_URL = '/manage/courses/c-1/lessons/l-1/quiz';

const course = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Miz', slug: 'khoa', title: 'Khóa một', description: '', level: 'Beginner', languageCode: 'en',
  languageName: 'Tiếng Anh', track: null, status: 'Draft', visibility: 'Public', orderIndex: 1, chapterCount: 1, lessonCount: 1,
  completedLessons: 0, progressPercent: 0, isEnrolled: false, sequentialLock: false,
  chapters: [{ id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1, lessons: [{ id: 'l-1', chapterId: 'ch-1', title: 'Bài 1', orderIndex: 1, isCompleted: false }] }],
};
const lesson = {
  id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa một', chapterTitle: 'Chương 1', title: 'Bài 1',
  contentMarkdown: 'Nội dung bài', videoUrl: null, orderIndex: 1, language: null, words: [], isCompleted: false,
  quiz: { questionCount: 1, passPercent: 80, bestScorePercent: null },
};

/** `routes` can be changed while the app runs. */
export function openApp(url: string, extra: Record<string, FakeRoute> = {}, languages: Language[] = []) {
  setStoredToken('jwt');
  const routes: Record<string, FakeRoute> = {
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Miz', role: 'Author', createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/languages': languages,
    'GET /api/courses': [],
    'GET /api/manage/courses': [course],
    'GET /api/manage/courses/c-1': course,
    'GET /api/lessons/l-1': lesson,
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', url);
  render(<App />);
  return { routes, calls, puts: () => calls.filter((c) => c.method === 'PUT').map((c) => c.body as UpsertQuizInput) };
}

/** Waits until the quiz is loaded. */
export async function openQuizEditor(quiz: FakeRoute, extra: Record<string, FakeRoute> = {}) {
  const app = openApp(QUIZ_URL, { [`GET ${QUIZ_API}`]: quiz, ...extra });
  await screen.findByRole('button', { name: 'Lưu quiz' });
  return app;
}

/** App keeps one query cache for a whole file: signing out empties it, on a page that loads nothing. */
export function closeApp() {
  localStorage.clear();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  confirm.mockRestore();
}

export const where = () => window.location.pathname + window.location.search;
const list = () => within(screen.getByRole('navigation', { name: 'Các câu trong quiz' }));
/** Of the list, from top to bottom, with what is flagged. */
export const rows = () => list().getAllByRole('button').map((row) => row.textContent!.replace(/\s+/g, ' ').trim());
/** What the list shows of the questions. */
export const prompts = () => rows().flatMap((row) => /^Câu \d+ ?(.*)$/.exec(row)?.[1] ?? []);
/** `name`: "Câu 2", "Bài đọc 1" or "Thông tin chung". */
export const row = (name: string) => list().getByRole('button', { name: new RegExp(`^${name}(?!\\d)`) });
export const openRow = (name: string) => fireEvent.click(row(name));
export const openedRow = () => list().getAllByRole('button').find((button) => button.getAttribute('aria-current'))!.textContent!.replace(/\s+/g, ' ').trim();

export const typedQuestion = (id: string, passageId?: string | null): ManageQuiz['questions'][number] => ({
  id, type: 'TypedAnswer', prompt: id, audioText: null, options: [], answers: ['x'], explanation: null, wordText: null,
  ...(passageId !== undefined && { passageId }),
});
