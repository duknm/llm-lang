// LỊCH SỬ THAY ĐỔI
// 2026-12-31: lessonQuizSource nhận thêm vai trò
// 2026-12-30: nháp có mã lượt làm và giờ lưu; hai tab và dọn nháp của bài không giới hạn giờ
// 2026-12-29: kết quả là lưới số câu, mở từng câu
// 2026-12-28: theo màn làm quiz riêng: tới từng câu qua bảng câu hỏi, nộp trong bảng câu hỏi
// 2026-12-28: thêm ca nháp đã bị tab khác nộp, StrictMode khi localStorage bị chặn, quiz đã bị xóa, nộp trước hạn
// 2026-12-28: tạo file

import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizRunner } from '@/components/QuizRunner';
import { lessonQuizSource } from '@/lib/lessonQuiz';
import { quizDraftKey } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRequest, FakeRoute } from '@/test/fakeApi';
import type { Quiz, QuizAttemptResult, QuizQuestion } from '@/types/api';

const MINUTE = 60_000;
const START = new Date('2026-12-28T08:00:00Z').getTime();
const KEY = quizDraftKey('u-1', 'l-1');
const GET = 'GET /api/lessons/l-1/quiz';
const POST = 'POST /api/lessons/l-1/quiz/attempts';
const BLANK_NOTICE = 'Đã hết giờ, bạn chưa trả lời câu nào nên bài không được nộp.';

const typed = (id: string, passageId: string | null = null): QuizQuestion => ({
  id,
  type: 'TypedAnswer',
  prompt: `Prompt ${id}`,
  audioText: null,
  options: [],
  passageId,
});
const quiz = (overrides: Partial<Quiz> = {}): Quiz => ({
  passPercent: 80,
  timeLimitMinutes: 10,
  language: null,
  passages: [],
  questions: [typed('q-1'), typed('q-2')],
  ...overrides,
});
const graded: QuizAttemptResult = {
  correctCount: 1,
  totalCount: 2,
  scorePercent: 50,
  passPercent: 80,
  passed: false,
  results: [],
};
const failure = (status: number, detail = 'Lỗi máy chủ.') => () => new Response(JSON.stringify({ detail }), { status });
/** Answers each call with the next one, and keeps the last. */
const inTurn = (...routes: FakeRoute[]) => (req: FakeRequest) => {
  const route = routes.length > 1 ? routes.shift() : routes[0];
  return typeof route === 'function' ? route(req) : route;
};
const pending = () => {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
};

const draftOf = (changes: Partial<QuizDraft> = {}): QuizDraft => ({
  deadline: START + 10 * MINUTE,
  minutes: 10,
  answers: { 'q-1': 'saved' },
  current: null,
  flagged: [],
  owner: 'earlier page',
  sent: false,
  code: 'code-1',
  savedAt: START,
  ...changes,
});
const store = (draft: QuizDraft, key = KEY) => localStorage.setItem(key, JSON.stringify(draft));
const stored = (key = KEY) => JSON.parse(localStorage.getItem(key) ?? 'null') as QuizDraft | null;
/** What this page hears when another tab writes the draft, or removes it. */
const otherTab = (draft: QuizDraft | null) => {
  if (draft) store(draft);
  else localStorage.removeItem(KEY);
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: KEY })));
};

function open({
  routes = {},
  limit = 10,
  userId = 'u-1',
  strict = false,
}: { routes?: Record<string, FakeRoute>; limit?: number | null | 'not sent'; userId?: string; strict?: boolean } = {}) {
  const calls = fakeApi({ [GET]: quiz(), [POST]: graded, ...routes });
  const onLessonChanged = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { networkMode: 'always' } } });
  const element = (
    <QuizRunner
      source={lessonQuizSource({ id: 'l-1', title: 'Bài 1', courseSlug: 'khoa', nextLessonId: null }, 'Learner')}
      userId={userId}
      summary={{ questionCount: 2, ...(limit !== 'not sent' && { timeLimitMinutes: limit }) }}
      onLeave={vi.fn()}
      onChanged={onLessonChanged}
    />
  );
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter([{ path: '*', element }])} />
    </QueryClientProvider>,
    { wrapper: strict ? StrictMode : undefined }
  );
  return {
    ...view,
    onLessonChanged,
    count: (method: string) => calls.filter((c) => c.method === method).length,
    submitted: () =>
      calls
        .filter((c) => c.method === 'POST')
        .map((c) => (c.body as { answers: { questionId: string; answer: string }[] }).answers.map((a) => `${a.questionId}=${a.answer}`)),
  };
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** Goes to the question first, if it is not the one shown. */
const box = async (number: number) => {
  const name = `Câu trả lời cho câu ${number}`;
  await screen.findByRole('button', { name: /^Đã làm/ });
  if (!screen.queryByRole('textbox', { name })) {
    click(/^Đã làm/);
    click(new RegExp(`^Câu ${number},`));
  }
  return screen.findByRole('textbox', { name });
};
/** By way of the question grid, where the button to submit is. */
const submit = (name = 'Nộp bài') => {
  click(/^Đã làm/);
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Bảng câu hỏi' })).getByRole('button', { name }));
};
const answer = async (number: number, value: string) => fireEvent.change(await box(number), { target: { value } });
const start = async () => {
  click('Bắt đầu làm bài');
  await box(1);
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Long enough for anything that should not happen to happen. */
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

describe('Timed quiz', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
    vi.setSystemTime(START);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the size and the limit first, and starts the clock only once the questions are there', async () => {
    const loading = pending();
    const page = open({ routes: { [GET]: () => loading.promise } });
    expect(screen.getByText('Bài có 2 câu, làm trong 10 phút.')).toBeInTheDocument();
    expect(page.count('GET')).toBe(0);

    click('Bắt đầu làm bài');
    await pass(5 * MINUTE);
    expect(stored()).toBeNull();
    loading.resolve(quiz());

    await box(1);
    expect(screen.getByRole('timer')).toHaveTextContent(/Còn lại (10:00|9:5\d)/);
    expect(stored()!.deadline).toBeGreaterThanOrEqual(START + 15 * MINUTE);
    expect(page.count('GET')).toBe(1);
  });

  it('does not start the clock when the learner has left before the questions came', async () => {
    const loading = pending();
    const page = open({ routes: { [GET]: () => loading.promise } });
    click('Bắt đầu làm bài');
    page.unmount();
    loading.resolve(quiz());
    await settle();
    expect(stored()).toBeNull();
  });

  it('opens a quiz without a limit right away and without a clock, and keeps a draft from the first answer on', async () => {
    const page = open({ limit: null, routes: { [GET]: quiz({ timeLimitMinutes: null }) } });
    await box(1);
    click('Đánh dấu xem lại');
    click('Sau');
    expect(localStorage.length).toBe(0);
    await answer(1, 'a');
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(stored()).toMatchObject({ deadline: null, minutes: null, answers: { 'q-1': 'a' }, flagged: ['q-1'], sent: false });
    await answer(2, 'b');
    submit();
    await screen.findByText(/Chưa đạt/);
    expect(page.submitted()).toEqual([['q-1=a', 'q-2=b']]);
    expect(stored()).toBeNull();
    click('Làm lại');
    expect(await box(1)).toHaveValue('');
  });

  it('works with an older API, which sends neither a limit nor passages', async () => {
    const { timeLimitMinutes: _, passages: __, ...old } = quiz();
    open({ limit: 'not sent', routes: { [GET]: old } });
    expect(await box(2)).toBeEnabled();
  });

  it('asks to start when the limit was set after the lesson was loaded', async () => {
    open({ limit: null });
    expect(await screen.findByRole('button', { name: 'Bắt đầu làm bài' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await start();
    expect(stored()!.minutes).toBe(10);
  });

  it('tells a screen reader about 5 minutes and 1 minute, and nothing in between', async () => {
    open();
    await start();
    const said = () => within(screen.getByRole('timer').parentElement!).getByRole('status').textContent;
    await pass(4 * MINUTE);
    expect(said()).toBe('');
    await pass(MINUTE + 1000);
    expect(said()).toBe('Còn 5 phút.');
    await pass(3 * MINUTE);
    expect(said()).toBe('Còn 5 phút.');
    await pass(MINUTE);
    expect(said()).toBe('Còn 1 phút.');
  });

  it('submits once when the time is over, and locks the answers', async () => {
    const sending = pending();
    const page = open({ routes: { [POST]: () => sending.promise } });
    await start();
    await answer(1, 'mine');

    await pass(10 * MINUTE + 1000);

    expect(screen.getByText('Đã hết giờ. Đang nộp bài...')).toBeInTheDocument();
    expect(await box(1)).toBeDisabled();
    expect(stored()!.sent).toBe(true);
    await pass(5 * MINUTE);
    expect(page.submitted()).toEqual([['q-1=mine', 'q-2=']]);

    sending.resolve(graded);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    expect(stored()).toBeNull();
    expect(page.onLessonChanged).toHaveBeenCalled();
    click('Làm lại');
    expect(screen.getByRole('button', { name: 'Bắt đầu làm bài' })).toBeInTheDocument();
    expect(page.count('POST')).toBe(1);
  });

  it('goes by the time of day, because timers sleep in a background tab', async () => {
    const page = open();
    await start();
    await answer(1, 'mine');
    vi.setSystemTime(START + 11 * MINUTE);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await screen.findByText(/Đã hết giờ\. Chưa đạt/);
    expect(page.count('POST')).toBe(1);
  });

  it('does not submit an attempt without answers when the time runs out on the open page', async () => {
    const page = open();
    await start();
    await answer(1, '   ');

    await pass(10 * MINUTE + 1000);

    expect(await screen.findByText(BLANK_NOTICE)).toBeInTheDocument();
    expect(page.count('POST')).toBe(0);
    expect(stored()).toBeNull();
    await start();
    expect(screen.queryByText(BLANK_NOTICE)).not.toBeInTheDocument();
    expect(await box(1)).toBeEnabled();
    expect(stored()!.deadline).toBeGreaterThan(Date.now() + 9 * MINUTE);
  });

  it('does not submit an attempt without answers that is opened after its time', async () => {
    store(draftOf({ deadline: START - MINUTE, answers: {} }));
    const page = open();

    expect(await screen.findByText(BLANK_NOTICE)).toBeInTheDocument();
    expect(page.count('POST')).toBe(0);
    expect(stored()).toBeNull();
    await start();
    expect(await box(1)).toBeEnabled();
  });

  it('submits what was answered when the attempt is opened after its time', async () => {
    store(draftOf({ deadline: START - MINUTE }));
    const page = open();
    await screen.findByText(/Đã hết giờ\. Chưa đạt/);
    expect(page.submitted()).toEqual([['q-1=saved', 'q-2=']]);
    expect(stored()).toBeNull();
  });

  it('keeps the answers and the lock when that fails, and submits again only on a click', async () => {
    const page = open({ routes: { [POST]: inTurn(failure(500), graded) } });
    await start();
    await answer(1, 'mine');
    await pass(10 * MINUTE + 1000);

    expect(await screen.findByText(/câu trả lời của bạn vẫn được giữ/)).toBeInTheDocument();
    expect(await box(1)).toBeDisabled();
    expect(await box(1)).toHaveValue('mine');
    await pass(5 * MINUTE);
    expect(page.count('POST')).toBe(1);

    click('Nộp lại');
    await screen.findByText(/Chưa đạt/);
    expect(page.submitted()).toEqual([['q-1=mine', 'q-2='], ['q-1=mine', 'q-2=']]);
  });

  it('does not submit by itself after a reload when it was tried before', async () => {
    store(draftOf({ deadline: START - MINUTE, sent: true }));
    const page = open();
    expect(await screen.findByRole('button', { name: 'Nộp lại' })).toBeEnabled();
    await settle();
    expect(page.count('POST')).toBe(0);
    click('Nộp lại');
    await screen.findByText(/Chưa đạt/);
    expect(page.count('POST')).toBe(1);
  });

  it('does not submit again when the learner is submitting as the time runs out', async () => {
    const sending = pending();
    const page = open({ routes: { [POST]: inTurn(() => sending.promise, graded) } });
    await start();
    await answer(1, 'a');
    await answer(2, 'b');
    await pass(9 * MINUTE + 50_000);
    submit();
    await pass(20_000);
    expect(page.count('POST')).toBe(1);
    sending.resolve(failure(500)());
    expect(await screen.findByRole('button', { name: 'Nộp lại' })).toBeEnabled();
    expect(page.count('POST')).toBe(1);
    expect(stored()!.sent).toBe(true);

    click('Nộp lại');
    expect(await screen.findByText(/Chưa đạt/)).toHaveTextContent('Đã hết giờ.');
  });

  it('does not say that the time was over when the answers were sent before that', async () => {
    const sending = pending();
    const page = open({ routes: { [POST]: () => sending.promise } });
    await start();
    await answer(1, 'a');
    await answer(2, 'b');
    await pass(9 * MINUTE + 50_000);
    submit();
    await pass(20_000);
    expect(screen.getByText('Đã hết giờ. Đang nộp bài...')).toBeInTheDocument();
    sending.resolve(graded);
    expect(await screen.findByText(/Chưa đạt/)).not.toHaveTextContent('Đã hết giờ');
    expect(page.count('POST')).toBe(1);
  });

  it('resumes after a reload with the old deadline, whatever the limit is now', async () => {
    store(draftOf({ deadline: START + 3 * MINUTE }));
    open({ limit: 60, routes: { [GET]: quiz({ timeLimitMinutes: 60 }) } });
    expect(await box(1)).toHaveValue('saved');
    expect(screen.getByRole('timer')).toHaveTextContent(/Còn lại (3:00|2:5\d)/);
    expect(screen.queryByRole('button', { name: 'Bắt đầu làm bài' })).not.toBeInTheDocument();
    await answer(2, 'more');
    expect(stored()).toMatchObject({ deadline: START + 3 * MINUTE, answers: { 'q-1': 'saved', 'q-2': 'more' } });
  });

  it('shows nobody the attempt of someone else', async () => {
    store(draftOf());
    open({ userId: 'u-2' });
    await start();
    expect(await box(1)).toHaveValue('');
    expect(stored()!.answers).toEqual({ 'q-1': 'saved' });
    expect(stored(quizDraftKey('u-2', 'l-1'))!.answers).toEqual({});
  });

  it.each([
    ['not JSON', '{'],
    ['another shape', '{"deadline":"soon"}'],
    ['answers that are not texts', JSON.stringify({ ...draftOf(), answers: { 'q-1': 5 } })],
  ])('ignores a broken draft: %s', async (_, json) => {
    localStorage.setItem(KEY, json);
    open();
    await start();
    expect(await box(1)).toHaveValue('');
  });

  it('never gives more time than the limit, also when the clock of the device was set back', async () => {
    store(draftOf({ deadline: START + 500 * MINUTE }));
    open();
    await box(1);
    expect(screen.getByRole('timer')).toHaveTextContent(/Còn lại (10:00|9:5\d)/);
  });

  it.each([false, true])('works without storage: it runs, and submits once (StrictMode: %s)', async (strict) => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const real = window.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: { ...real, getItem: blocked, setItem: blocked, removeItem: blocked, clear: () => {} },
    });
    try {
      const page = open({ strict });
      await start();
      await answer(1, 'mine');
      await pass(10 * MINUTE + 1000);
      await screen.findByText(/Đã hết giờ\. Chưa đạt/);
      expect(page.count('POST')).toBe(1);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: real });
    }
  });

  it('forgets the attempt after submitting, also when the learner has left the page', async () => {
    const sending = pending();
    const page = open({ routes: { [POST]: () => sending.promise } });
    await start();
    await answer(1, 'a');
    await answer(2, 'b');
    submit();
    await waitFor(() => expect(page.count('POST')).toBe(1));
    page.unmount();
    expect(stored()).not.toBeNull();
    sending.resolve(graded);
    await waitFor(() => expect(stored()).toBeNull());
  });

  it('forgets the attempt when the quiz is gone', async () => {
    store(draftOf());
    const page = open({ routes: { [GET]: failure(404) } });
    await waitFor(() => expect(stored()).toBeNull());
    await settle();
    expect(page.onLessonChanged).toHaveBeenCalledTimes(1);
  });

  it('tells the page once per answer that a quiz without a limit is gone, also before it was ever shown', async () => {
    const page = open({ limit: null, routes: { [GET]: failure(404) } });
    await screen.findByRole('button', { name: 'Tải lại' });
    await settle();
    expect(page.onLessonChanged).toHaveBeenCalledTimes(1);

    click('Tải lại');
    await waitFor(() => expect(page.onLessonChanged).toHaveBeenCalledTimes(2));
    await settle();
    expect(page.onLessonChanged).toHaveBeenCalledTimes(2);
    expect(page.count('GET')).toBe(2);
  });

  it('tells the page once per answer when the quiz is gone as the questions are loaded again', async () => {
    const page = open({
      limit: null,
      routes: { [GET]: inTurn(quiz({ timeLimitMinutes: null }), failure(404)), [POST]: failure(409) },
    });
    await answer(1, 'a');
    await answer(2, 'b');
    submit();
    fireEvent.click(await screen.findByRole('button', { name: 'Tải lại câu hỏi' }));
    const again = await screen.findByRole('button', { name: 'Thử lại' });
    await settle();
    expect(page.onLessonChanged).toHaveBeenCalledTimes(1);

    fireEvent.click(again);
    await waitFor(() => expect(page.onLessonChanged).toHaveBeenCalledTimes(2));
    await settle();
    expect(page.onLessonChanged).toHaveBeenCalledTimes(2);
  });

  describe('when the quiz was changed (409)', () => {
    const changed = quiz({ questions: [typed('q-1'), typed('q-3')] });

    it('reloads on a click while there is time, with the same deadline and answers', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), changed), [POST]: inTurn(failure(409), graded) } });
      await start();
      const { deadline } = stored()!;
      await answer(1, 'a');
      await answer(2, 'b');
      submit();
      fireEvent.click(await screen.findByRole('button', { name: 'Tải lại câu hỏi' }));
      await waitFor(() => expect(screen.queryByText('Prompt q-2')).not.toBeInTheDocument());
      expect(await box(1)).toHaveValue('a');
      expect(await box(2)).toHaveValue('');
      expect(screen.getByText('Prompt q-3')).toBeInTheDocument();
      expect(stored()!.deadline).toBe(deadline);
      expect(page.count('POST')).toBe(1);
    });

    it('reloads and submits with one click after the time is over', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), changed), [POST]: inTurn(failure(409), failure(409), graded) } });
      await start();
      await answer(1, 'a');
      await pass(10 * MINUTE + 1000);
      expect(await screen.findByText(/Đề vừa được sửa\. Câu mới sẽ tính là bỏ trống\./)).toBeInTheDocument();
      await pass(MINUTE);
      expect([page.count('GET'), page.count('POST')]).toEqual([1, 1]);

      click('Tải lại đề và nộp');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Tải lại đề và nộp' })).toBeEnabled());
      expect([page.count('GET'), page.count('POST')]).toEqual([2, 2]);
      click('Tải lại đề và nộp');
      await screen.findByText(/Chưa đạt/);
      expect(page.submitted()[2]).toEqual(['q-1=a', 'q-3=']);
    });

    it('loads the new questions first when the time runs out before the reload', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), changed), [POST]: inTurn(failure(409), graded) } });
      await start();
      await answer(1, 'a');
      await answer(2, 'b');
      submit();
      await screen.findByRole('button', { name: 'Tải lại câu hỏi' });
      await pass(10 * MINUTE + 1000);
      await screen.findByText(/Đã hết giờ\. Chưa đạt/);
      expect(page.submitted()).toEqual([
        ['q-1=a', 'q-2=b'],
        ['q-1=a', 'q-3='],
      ]);
    });

    it('still asks for a reload when loading the new questions fails', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), failure(500), changed), [POST]: inTurn(failure(409), graded) } });
      await start();
      await answer(1, 'a');
      await pass(10 * MINUTE + 1000);
      fireEvent.click(await screen.findByRole('button', { name: 'Tải lại đề và nộp' }));
      await screen.findByText('Lỗi máy chủ.');
      click('Tải lại đề và nộp');
      await screen.findByText(/Chưa đạt/);
      expect([page.count('GET'), page.count('POST')]).toEqual([3, 2]);
    });

    it('ends an attempt without answers right away, even when the new questions cannot be loaded', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), failure(500)), [POST]: failure(409) } });
      await start();
      submit('Vẫn nộp bài');
      await screen.findByRole('button', { name: 'Tải lại câu hỏi' });
      await pass(10 * MINUTE + 1000);
      expect(await screen.findByText(BLANK_NOTICE)).toBeInTheDocument();
      expect([page.count('GET'), page.count('POST')]).toEqual([1, 1]);
      expect(stored()).toBeNull();
    });

    it('does not submit when none of the answers fits the new questions', async () => {
      const page = open({ routes: { [GET]: inTurn(quiz(), quiz({ questions: [typed('q-9')] })), [POST]: failure(409) } });
      await start();
      await answer(1, 'a');
      await pass(10 * MINUTE + 1000);
      fireEvent.click(await screen.findByRole('button', { name: 'Tải lại đề và nộp' }));
      expect(await screen.findByText(BLANK_NOTICE)).toBeInTheDocument();
      expect(page.count('POST')).toBe(1);
      expect(stored()).toBeNull();
    });
  });

  it('clears drafts that nobody has touched for a month, but not the one that is opened', async () => {
    const DAY = 24 * 60 * MINUTE;
    const untimed = { deadline: null, minutes: null };
    const [old, recent] = [quizDraftKey('u-1', 'l-old'), quizDraftKey('u-1', 'l-recent')];
    store(draftOf({ ...untimed, savedAt: START - 31 * DAY }), old);
    store(draftOf({ ...untimed, savedAt: START - 29 * DAY }), recent);
    store(draftOf({ ...untimed, savedAt: START - 31 * DAY, current: 'q-1' }));
    open({ limit: null, routes: { [GET]: quiz({ timeLimitMinutes: null }) } });
    expect(await box(1)).toHaveValue('saved');
    expect(stored(old)).toBeNull();
    expect(stored(recent)).not.toBeNull();
  });

  describe('in two tabs', () => {
    const ELSEWHERE = 'Bài này đang được làm ở tab khác.';

    it('without a limit: the first one to answer has it, the other one gives way without writing', async () => {
      const page = open({ limit: null, routes: { [GET]: quiz({ timeLimitMinutes: null }) } });
      await box(1);
      const theirs = draftOf({ deadline: null, minutes: null, owner: 'other tab', answers: { 'q-1': 'theirs' }, current: 'q-1' });
      // The news of it has not arrived yet.
      store(theirs);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'mine' } });
      expect(await screen.findByText(ELSEWHERE)).toBeInTheDocument();
      expect(stored()).toEqual(theirs);
      click('Làm tiếp ở đây');
      expect(await box(1)).toHaveValue('theirs');
      await pass(24 * 60 * MINUTE);
      expect(page.count('POST')).toBe(0);
    });

    it('gives way to the tab opened later, and submits nothing when the time is over', async () => {
      const page = open();
      await start();
      await answer(1, 'a');
      otherTab({ ...stored()!, owner: 'other tab', answers: { 'q-1': 'newer' } });
      expect(await screen.findByText(ELSEWHERE)).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      await pass(11 * MINUTE);
      expect(page.count('POST')).toBe(0);
      expect(stored()!.owner).toBe('other tab');

      click('Làm tiếp ở đây');
      await screen.findByText(/Chưa đạt/);
      expect(page.submitted()).toEqual([['q-1=newer', 'q-2=']]);
    });

    it('takes the attempt back with the answers given in the other tab', async () => {
      open();
      await start();
      otherTab({ ...stored()!, owner: 'other tab', answers: { 'q-1': 'newer' } });
      click('Làm tiếp ở đây');
      expect(await box(1)).toHaveValue('newer');
      expect(stored()!.owner).not.toBe('other tab');
    });

    it.each(['writes', 'goes to another question', 'submits', 'runs out of time'])(
      'looks again before it %s, because the news from the other tab can be late',
      async (action) => {
        const page = open();
        await start();
        await answer(1, 'a');
        await answer(2, 'b');
        const taken = { ...stored()!, owner: 'other tab' };
        store(taken);
        if (action === 'writes') fireEvent.change(screen.getByRole('textbox'), { target: { value: 'overwritten' } });
        else if (action === 'goes to another question') click('Trước');
        else if (action === 'submits') submit();
        else await pass(10 * MINUTE + 1000);
        expect(await screen.findByText(ELSEWHERE)).toBeInTheDocument();
        await settle();
        expect(stored()).toEqual(taken);
        expect(page.count('POST')).toBe(0);
      }
    );

    it('says so when the other tab has finished', async () => {
      const page = open();
      await start();
      otherTab(null);
      expect(await screen.findByText('Bài này đã được nộp hoặc đã hết giờ ở tab khác.')).toBeInTheDocument();
      expect(page.onLessonChanged).toHaveBeenCalled();
      click('Làm lại');
      expect(screen.getByRole('button', { name: 'Bắt đầu làm bài' })).toBeInTheDocument();
    });

    it('does not bring back an attempt that the other tab has submitted, before the news of it arrives', async () => {
      const page = open();
      await start();
      await answer(1, 'a');
      // No storage event in this test: this tab only finds out when it looks.
      store({ ...stored()!, owner: 'other tab' });
      await answer(1, 'b');
      await screen.findByText(ELSEWHERE);
      localStorage.removeItem(KEY);

      click('Làm tiếp ở đây');
      expect(await screen.findByText('Bài này đã được nộp hoặc đã hết giờ ở tab khác.')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      await pass(11 * MINUTE);
      expect(stored()).toBeNull();
      expect(page.count('POST')).toBe(0);
    });

    it('joins the attempt that another tab has started since this page was opened', async () => {
      open();
      store(draftOf({ deadline: START + 4 * MINUTE, owner: 'other tab' }));
      await start();
      expect(await box(1)).toHaveValue('saved');
      expect(stored()!.deadline).toBe(START + 4 * MINUTE);
    });
  });

  it('shows a passage once above its questions, and marks in every text but typed answers', async () => {
    const page = open({
      limit: null,
      routes: {
        [GET]: quiz({
          timeLimitMinutes: null,
          passages: [
            { id: 'p-1', title: 'A [b]title[/b]', content: 'Line 1\nLine [u]2[/u]', source: 'My book' },
            { id: 'p-2', title: null, content: 'Second', source: null },
          ],
          questions: [
            { ...typed('q-1'), type: 'SingleChoice', prompt: 'The [u]ch[/u]air', options: ['[u]a[/u]', 'b'] },
            typed('q-2', 'p-1'),
            typed('q-3', 'p-1'),
            typed('q-4', 'p-2'),
          ],
        }),
        [POST]: {
          ...graded,
          results: [
            { questionId: 'q-1', isCorrect: false, correctAnswers: ['[u]a[/u]'], explanation: 'See [b]this[/b]' },
            { questionId: 'q-2', isCorrect: false, correctAnswers: ['[u]typed[/u]'], explanation: null },
          ],
        },
      },
    });
    fireEvent.click(await screen.findByRole('radio', { name: 'A. a' }));
    expect(screen.getByText('ch').tagName).toBe('U');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    click('Sau');
    const first = await screen.findByRole('region', { name: 'Đoạn văn cho câu 2 đến 3' });
    expect(first).toHaveTextContent('Đọc đoạn văn và trả lời câu 2 đến 3');
    expect(within(first).getByText('title').tagName).toBe('STRONG');
    expect(within(first).getByText('2').tagName).toBe('U');
    expect(first).toHaveTextContent('Nguồn: My book');
    expect(first).toHaveAttribute('tabindex', '0');
    click('Sau');
    // The same element: it keeps its place while its questions change.
    expect(screen.getByRole('region')).toBe(first);
    click('Sau');
    expect(screen.getByRole('region', { name: 'Đoạn văn cho câu 4' })).toHaveTextContent('Second');

    submit('Vẫn nộp bài');
    await screen.findByText(/Chưa đạt/);
    // The option as the API knows it, with its marks.
    expect(page.submitted()[0][0]).toBe('q-1=[u]a[/u]');
    click('Câu 1, sai');
    expect(screen.getByText('this').tagName).toBe('STRONG');
    expect(screen.getAllByText('a').map((node) => node.tagName)).toEqual(['U']);
    expect(screen.getByText('Bạn chọn, đúng').closest('li')).toHaveTextContent('A. a');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sau' }));
    expect(screen.getByText('[u]typed[/u]')).toBeInTheDocument();
  });
});
