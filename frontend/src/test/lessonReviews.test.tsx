// LỊCH SỬ THAY ĐỔI
// 2026-12-30: theo câu mới của khóa không gắn ngôn ngữ
// 2026-12-28: API giả có khóa của bài học, vì mục lục báo lỗi khi không tải được
// 2026-12-24: thêm test vào lại phiên ôn của khóa khi API chậm, câu báo thẻ không còn; bọc act khi đổi trang
// 2026-12-24: tạo file, thêm từ của bài học vào Ôn tập và ôn theo khóa học

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { localDay } from '@/lib/utils';
import { fakeApi } from '@/test/fakeApi';
import type { Language, LessonReviewStatus, ReviewCard, ReviewCourse, User } from '@/types/api';

const chinese: Language = {
  code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: 'zh-CN',
};
const word = (text: string) => ({ text, textAlt: null, reading: null, meaningVi: `nghĩa ${text}`, example: null });
const status = (startedCount: number, newCardsToday = startedCount, addedCount = 0): LessonReviewStatus => ({
  addedCount, startedCount, wordCount: 15, newCardsToday, dailyLimit: 10,
});
const problem = (code: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status: code });

const course: ReviewCourse = { courseId: 'c-1', title: 'Khóa HSK', languageName: 'Tiếng Trung', startedCount: 10, dueCount: 10 };
const card: ReviewCard = {
  id: 'card-1', state: 'New', dueAt: new Date(Date.now() - 60_000).toISOString(), lastReviewAt: null, stability: 0, difficulty: 0,
  scheduledDays: 0, learningStep: 0, reps: 0, lapses: 0, courseId: 'c-1', courseTitle: 'Khóa HSK',
  word: {
    id: 'w-1', languageCode: 'zh', direction: 'ltr', fontFamily: 'sans-serif', text: '学习', textAlt: null, reading: 'xuéxí',
    meaningVi: 'học tập', meaningsEn: [], example: null,
  },
};

// App keeps one query cache for the whole file, so every test has a user and a lesson of its own.
let testNumber = 0;
const lessonPath = () => `/lessons/l-${testNumber}`;

type Answers = { status?: unknown; add?: unknown; [route: string]: unknown };

function openApp(path: string, { status, add, ...routes }: Answers = {}, language: Language | null = chinese) {
  const user: User = {
    id: crypto.randomUUID(), email: 'learner@example.test', displayName: 'Moi', role: 'Learner', createdAt: '2026-01-01T00:00:00Z',
  };
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': user,
    'GET /api/courses': [],
    [`GET /api${lessonPath()}`]: {
      id: `l-${testNumber}`, chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa HSK', chapterTitle: 'Chương 1', title: 'Bài 1',
      contentMarkdown: 'Nội dung bài', orderIndex: 1, language, words: [word('学习')], isCompleted: false, quiz: null,
    },
    'GET /api/courses/khoa': { id: 'c-1', slug: 'khoa', title: 'Khóa HSK', completedLessons: 0, lessonCount: 1, progressPercent: 0, chapters: [] },
    'GET /api/word-lists': [],
    [`GET /api${lessonPath()}/review-cards`]: status,
    [`POST /api${lessonPath()}/review-cards`]: add,
    ...routes,
  });
  window.history.pushState({}, '', path);
  render(<App />);
  return { calls, actor: userEvent.setup() };
}

const panel = async () => within(await screen.findByRole('region', { name: 'Ôn tập từ của bài' }));
/** Like following a link: the app, and what it has loaded, stays. */
const goTo = (path: string) =>
  act(() => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
const addButton = (box: Awaited<ReturnType<typeof panel>>) => box.getByRole('button', { name: 'Thêm vào Ôn tập' });

beforeEach(() => {
  testNumber += 1;
  window.history.pushState({}, '', '/');
});
afterEach(() => vi.restoreAllMocks());

describe('Adding the words of a lesson to the reviews', () => {
  it('adds words once with the local day start, then shows the new numbers and the limit', async () => {
    const { calls, actor } = openApp(lessonPath(), { status: status(0, 4), add: status(6, 10, 6) });
    const box = await panel();
    expect(await box.findByText('Đã thêm 0/15 từ vào Ôn tập')).toBeInTheDocument();
    expect(box.getByText('Hôm nay còn thêm được 6 từ mới.')).toBeInTheDocument();
    expect(box.queryByRole('link')).not.toBeInTheDocument();

    await actor.dblClick(addButton(box));

    expect(await box.findByText('Đã thêm 6/15 từ vào Ôn tập')).toBeInTheDocument();
    expect(box.getByRole('status')).toHaveTextContent('Đã thêm 6 từ mới.');
    expect(box.getByText('Hôm nay bạn đã thêm đủ 10 từ mới. Hãy quay lại vào ngày mai.')).toBeInTheDocument();
    expect(addButton(box)).toBeDisabled();
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { dayStart: localDay(new Date()).start.toISOString() },
    ]);
  });

  it('has nothing left to add when every word is there', async () => {
    openApp(lessonPath(), { status: status(15, 0) });
    const box = await panel();
    expect(await box.findByText('Bạn đã thêm hết từ của bài này.')).toBeInTheDocument();
    expect(addButton(box)).toBeDisabled();
  });

  it('explains why a course without a language cannot be used', async () => {
    openApp(lessonPath(), { status: status(0) }, null);
    const box = await panel();
    expect(await box.findByText(/không gắn ngôn ngữ/)).toBeInTheDocument();
    expect(addButton(box)).toBeDisabled();
  });

  it.each([403, 404])('is hidden when the API answers %d, and the lesson still works', async (code) => {
    const { calls } = openApp(lessonPath(), { status: problem(code, 'Không có.') });
    expect(await screen.findByText('Nội dung bài')).toBeInTheDocument();
    await waitFor(() => expect(calls.some((c) => c.path === `/api${lessonPath()}/review-cards`)).toBe(true));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Ôn tập từ của bài' })).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('学习')).toBeInTheDocument();
  });

  it('shows an error next to the button, and the words can be added again', async () => {
    const answers = [problem(429, 'Quá nhiều yêu cầu.')(), status(10, 10, 10)];
    const { actor } = openApp(lessonPath(), { status: status(0), add: () => answers.shift() });
    const box = await panel();
    await box.findByText('Đã thêm 0/15 từ vào Ôn tập');

    await actor.click(addButton(box));
    expect(await box.findByRole('alert')).toHaveTextContent('Quá nhiều yêu cầu.');
    expect(screen.getByText('Nội dung bài')).toBeInTheDocument();

    await actor.click(addButton(box));
    expect(await box.findByText('Đã thêm 10/15 từ vào Ôn tập')).toBeInTheDocument();
    expect(box.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the course and its new cards on the review page right away, also when that page was open before', async () => {
    let courses: ReviewCourse[] = [];
    const { actor } = openApp('/review', {
      'GET /api/review-cards/courses': () => courses,
      status: status(0),
      add: () => {
        courses = [course];
        return status(10, 10, 10);
      },
    });
    // The empty answer is in the cache now, and stays fresh for a while.
    expect(await screen.findByText(/Chưa có từ nào/)).toBeInTheDocument();
    goTo(lessonPath());

    const box = await panel();
    await box.findByText('Đã thêm 0/15 từ vào Ôn tập');
    await actor.click(addButton(box));
    await actor.click(await box.findByRole('link', { name: 'Mở trang Ôn tập' }));

    expect(await screen.findByRole('heading', { name: 'Khóa HSK' })).toBeInTheDocument();
    expect(screen.getByText('10 thẻ đến hạn hôm nay')).toBeInTheDocument();
  });

  it('counts again when the lesson is opened after the author removed words', async () => {
    let current = status(10, 0);
    const { actor } = openApp(lessonPath(), { status: () => current, 'GET /api/review-cards/courses': [course] });
    const box = await panel();
    await box.findByText('Đã thêm 10/15 từ vào Ôn tập');
    await actor.click(box.getByRole('link', { name: 'Mở trang Ôn tập' }));
    await screen.findByRole('heading', { name: 'Khóa HSK' });

    current = { ...status(8, 0), wordCount: 12 };
    window.history.back();

    expect(await screen.findByText('Đã thêm 8/12 từ vào Ôn tập')).toBeInTheDocument();
  });
});

describe('Course words on the review page', () => {
  it('reviews one course, without the credit of the shared dictionary', async () => {
    const { actor } = openApp('/review', {
      'GET /api/review-cards/courses': [course],
      'GET /api/review-cards/due': { total: 1, cards: [card] },
    });
    const urls = () => vi.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url));
    expect(await screen.findByRole('heading', { name: 'Từ trong khóa học' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CVDICT' })).toBeVisible();

    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
    await actor.click(await screen.findByRole('button', { name: 'Lật thẻ' }));

    expect(screen.getByText('học tập')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CVDICT' })).not.toBeInTheDocument();
    const due = urls().find((url) => url.includes('/review-cards/due'));
    expect(due).toContain('courseId=c-1');
    expect(due).not.toContain('wordListId');

    await actor.click(screen.getByRole('button', { name: 'Chọn bộ khác' }));
    expect(await screen.findByRole('link', { name: 'CVDICT' })).toBeVisible();
  });

  it('waits for the words that were just added when the course is reviewed again', async () => {
    let giveCards = (_: unknown) => {};
    const due = [
      { total: 1, cards: [card] },
      new Promise((resolve) => (giveCards = resolve)),
    ];
    const { actor } = openApp('/review', {
      status: status(1),
      add: status(11, 10, 10),
      'GET /api/review-cards/courses': [course],
      'GET /api/review-cards/due': () => due.shift(),
      'POST /api/review-cards/card-1/reviews': () => ({
        ...card, state: 'Review', reps: 1, dueAt: new Date(Date.now() + 8 * 86_400_000).toISOString(),
      }),
    });
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
    await actor.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await actor.click(screen.getByRole('button', { name: /Dễ/ }));
    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();

    goTo(lessonPath());
    const box = await panel();
    await box.findByText('Đã thêm 1/15 từ vào Ôn tập');
    await actor.click(addButton(box));
    await box.findByText('Đã thêm 11/15 từ vào Ôn tập');
    await actor.click(box.getByRole('link', { name: 'Mở trang Ôn tập' }));
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));

    expect(await screen.findByText('Đang tải thẻ ôn tập...')).toBeInTheDocument();
    expect(screen.queryByText('Bạn đã ôn hết thẻ hôm nay.')).not.toBeInTheDocument();
    await act(async () => giveCards({ total: 1, cards: [{ ...card, id: 'card-2', word: { ...card.word, text: '你好' } }] }));
    expect(await screen.findByText('你好')).toBeInTheDocument();
  });

  it('explains why a card of a course is gone', async () => {
    const due = [{ total: 1, cards: [card] }, { total: 0, cards: [] }];
    const { actor } = openApp('/review', {
      'GET /api/review-cards/courses': [course],
      'GET /api/review-cards/due': () => due.shift(),
      'POST /api/review-cards/card-1/reviews': problem(404, 'Không tìm thấy thẻ ôn tập.'),
    });
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
    await actor.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await actor.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('từ đã bị xóa khỏi bài học, hoặc bạn không còn mở được khóa học');
  });

  it('is left out when the API does not have it yet', async () => {
    const { calls } = openApp('/review');
    await waitFor(() => expect(calls.some((c) => c.path === '/api/review-cards/courses')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Từ trong khóa học' })).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers to try again after another error, next to working word lists', async () => {
    openApp('/review', { 'GET /api/review-cards/courses': problem(429, 'Quá nhiều yêu cầu.') });
    expect(await screen.findByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(screen.getByText('Chưa có bộ từ nào.')).toBeInTheDocument();
  });
});
