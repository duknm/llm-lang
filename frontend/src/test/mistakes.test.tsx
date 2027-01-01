// LỊCH SỬ THAY ĐỔI
// 2027-01-01: thêm ca cuộn ở màn hình thấp, bấm đúp, tải lại khi tới giờ, số câu còn lại sau 404 và 409, bài về nhà đúng hết
// 2026-12-31: tạo file, Sổ câu sai: danh sách, phiên làm lại, trang chủ, menu, dòng ở trang kết quả

import { StrictMode, useEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { useShowQuestion } from '@/lib/showQuestion';
import { fakeApi } from '@/test/fakeApi';
import type { CheckMistakeInput, CheckMistakeResult, MistakeCourse, MistakeItem, Mistakes } from '@/types/api';

const NOW = '2026-12-31T05:00:00Z';
const BOOK = 'GET /api/mistakes', SUMMARY = 'GET /api/mistakes/summary', PRACTICE = 'GET /api/mistakes/practice';
const answersOf = (id: string) => `POST /api/mistakes/${id}/answers`;

const english: MistakeCourse = {
  id: 'c-1', title: 'Tiếng Anh', total: 2, dueCount: 2, nextDueAt: null,
  language: { code: 'en', name: 'Tiếng Anh', nativeName: 'English', direction: 'ltr', fontFamily: 'Inter', ttsLocale: 'en-US' },
};
const maths: MistakeCourse = { id: 'c-2', title: 'Toán', language: null, total: 1, dueCount: 1, nextDueAt: null };

const item = (questionId: string, extra: Partial<MistakeItem> = {}): MistakeItem => ({
  questionId, courseId: 'c-1', lessonId: 'l-1', assignmentId: null, sourceTitle: 'Bài 1', type: 'SingleChoice', prompt: `Đề ${questionId}`,
  audioText: null, wordText: null, options: ['Một', 'Hai', 'Ba'], correctAnswers: ['Hai'], explanation: `Giải ${questionId}`, passageId: null,
  givenAnswer: 'Ba', wrongAt: '2026-12-30T05:00:00Z', rightCount: 0, retryAt: null, revision: `r-${questionId}`, ...extra,
});
const waiting = (id: string, retryAt: string, extra: Partial<MistakeItem> = {}) => item(id, { rightCount: 1, retryAt, ...extra });

const book = (items: MistakeItem[], extra: Partial<Mistakes> = {}): Mistakes => {
  const isDue = ({ retryAt }: MistakeItem) => retryAt === null || Date.parse(retryAt) <= Date.parse(NOW);
  const nextDueAt = (of: MistakeItem[]) => of.filter((one) => !isDue(one)).map(({ retryAt }) => retryAt!).sort()[0] ?? null;
  return {
    total: items.length, dueCount: items.filter(isDue).length, nextDueAt: nextDueAt(items), rememberedCount: 0, serverNow: NOW, passages: [], items,
    courses: [english, maths].filter(({ id }) => items.some(({ courseId }) => courseId === id)).map((course) => {
      const own = items.filter(({ courseId }) => courseId === course.id);
      return { ...course, total: own.length, dueCount: own.filter(isDue).length, nextDueAt: nextDueAt(own) };
    }),
    ...extra,
  };
};

const graded = (isCorrect: boolean, extra: Partial<CheckMistakeResult> = {}) => ({ body }: { body: unknown }): CheckMistakeResult => ({
  isCorrect, givenAnswer: (body as CheckMistakeInput).answer, correctAnswers: ['Hai'], explanation: 'Vì hai là hai.',
  rightCount: isCorrect ? 1 : 0, retryAt: isCorrect ? '2026-12-31T13:00:00Z' : null, hasLeft: false, serverNow: NOW, ...extra,
});
const failure = (status: number) => () => new Response('{}', { status });

/** The clock of the device; only Date is fake. */
function at(time: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(time) });
}

function open(url: string, routes: Record<string, unknown> = {}, role = 'Learner') {
  setStoredToken('jwt');
  const all: Record<string, unknown> = {
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Moi', role, createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/courses': [], 'GET /api/assignments': [], ...routes,
  };
  const calls = fakeApi(all);
  window.history.pushState({}, '', url);
  render(<App />);
  const sent = (route: string) => calls.filter(({ method, path }) => `${method} ${path}` === route);
  return { actor: userEvent.setup(), routes: all, sent };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const practise = (items: MistakeItem[], routes: Record<string, unknown> = {}, extra: Partial<Mistakes> = {}) =>
  open('/mistakes/practice', { [PRACTICE]: book(items, extra), [BOOK]: book(items, extra), ...routes });
const clockText = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// As in exercises.test.tsx: leaves the page before the cache is cleared, so nothing is loaded for the next test.
afterEach(async () => {
  await act(async () => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await act(async () => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('The book', () => {
  it('shows what to answer again, by course and lesson, and opens a question', async () => {
    at(NOW);
    const { actor } = open('/mistakes', {
      [BOOK]: book([
        item('q1', { passageId: 'p-1' }), item('q2', { lessonId: null, assignmentId: 'a-1', sourceTitle: 'Tuần 1', givenAnswer: '' }),
        item('q3', { courseId: 'c-2', lessonId: 'l-9', sourceTitle: 'Phân số', prompt: 'Tính ![hình vẽ](/images/0123456789abcdef0123456789abcdef.png)' }),
      ], { passages: [{ id: 'p-1', title: null, content: 'Bài đọc dài', source: null }] }),
    });
    expect(await screen.findByText('3 câu cần làm lại')).toBeInTheDocument();
    const course = within(screen.getByRole('region', { name: 'Tiếng Anh' }));
    expect(course.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Bài 1', 'Bài tập về nhà: Tuần 1']);
    // A list has no room for pictures.
    expect(screen.getByRole('button', { name: /hình: hình vẽ/ })).toBeInTheDocument();

    await actor.click(course.getByRole('button', { name: /Đề q1/ }));
    const window_ = within(screen.getByRole('dialog', { name: 'Câu 1' }));
    for (const text of ['Bài đọc dài', 'Bạn chọn', 'Đáp án đúng', 'Giải q1']) expect(window_.getByText(text)).toBeInTheDocument();
    await actor.click(window_.getByRole('button', { name: 'Sau' }));
    expect(within(screen.getByRole('dialog', { name: 'Câu 2' })).getByText('(bỏ trống)')).toBeInTheDocument();
    // Another course may have another language: it has a window of its own.
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sau' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('filters by course, also for the session', async () => {
    const { actor } = open('/mistakes', { [BOOK]: book([item('q1'), item('q2'), item('q3', { courseId: 'c-2' })]) });
    await actor.click(await screen.findByRole('button', { name: 'Toán (1)' }));
    expect(screen.getByText('1 câu cần làm lại')).toBeInTheDocument();
    expect(screen.queryByText('Đề q1')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Làm lại' })).toHaveAttribute('href', '/mistakes/practice?course=c-2');
    await actor.click(button('Tất cả (3)'));
    expect(screen.getByRole('link', { name: 'Làm lại' })).toHaveAttribute('href', '/mistakes/practice');
  });

  it('has no filter for a single course, and says when the list is cut', async () => {
    open('/mistakes', { [BOOK]: book([item('q1')], { total: 320, dueCount: 310 }) });
    expect(await screen.findByText('310 câu cần làm lại')).toBeInTheDocument();
    expect(screen.getByText(/là 1 câu sai gần nhất trong 320 câu/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Lọc theo khóa' })).not.toBeInTheDocument();
  });

  it.each([
    ['never wrong', book([]), /Bạn chưa sai câu nào/],
    ['all remembered', book([], { rememberedCount: 7 }), /bạn đã nhớ hết 7 câu/],
  ])('says why it is empty: %s', async (_, data, text) => {
    open('/mistakes', { [BOOK]: data });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Làm lại' })).not.toBeInTheDocument();
  });

  it('says when the next question comes, by the clock of the device, and loads it then', async () => {
    // Three hours ahead of the server.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true, now: new Date('2026-12-31T08:00:00Z') });
    const pass = (minutes: number) => act(async () => void (await vi.advanceTimersByTimeAsync(minutes * 60_000)));
    const { routes, sent } = open('/mistakes', { [BOOK]: book([waiting('q1', '2026-12-31T06:00:00Z'), waiting('q2', '2026-12-31T07:00:00Z')]) });
    const time = clockText('2026-12-31T09:00:00Z');
    expect(await screen.findByText(new RegExp(`Câu tiếp theo lúc ${time}`))).toBeInTheDocument();
    expect(screen.getByText(`Đúng 1 lần, làm lại sau ${time}`)).toBeInTheDocument();
    expect(screen.queryByText(/Cần làm lại/)).not.toBeInTheDocument();

    routes[BOOK] = book([item('q1', { rightCount: 1 }), waiting('q2', '2026-12-31T07:00:00Z')], { serverNow: '2026-12-31T06:00:01Z' });
    await pass(59);
    expect(sent(BOOK)).toHaveLength(1);
    await pass(2);
    expect(await screen.findByText('1 câu cần làm lại')).toBeInTheDocument();
    expect(screen.getByText('Cần làm lại, đã đúng 1 lần')).toBeInTheDocument();
    expect(sent(BOOK)).toHaveLength(2);
  });

  it('takes the next time from the whole book, not from the questions in the list', async () => {
    at(NOW);
    const all = book([waiting('q1', '2026-12-31T09:00:00Z'), waiting('q2', '2026-12-31T10:00:00Z', { courseId: 'c-2' })], { total: 320, nextDueAt: '2026-12-31T06:00:00Z' });
    all.courses[1].nextDueAt = '2026-12-31T08:00:00Z';
    const { actor } = open('/mistakes', { [BOOK]: all });
    expect(await screen.findByText(new RegExp(`Câu tiếp theo lúc ${clockText('2026-12-31T06:00:00Z')}`))).toBeInTheDocument();
    await actor.click(button('Toán (1)'));
    expect(screen.getByText(new RegExp(`Câu tiếp theo lúc ${clockText('2026-12-31T08:00:00Z')}`))).toBeInTheDocument();
  });

  it('explains itself with an older API, whose menu then has no such item', async () => {
    open('/mistakes');
    expect(await screen.findByText(/Máy chủ đang cập nhật, chưa xem được sổ câu sai/)).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: 'Câu sai' })).toEqual([]);
  });
});

describe('Practising', () => {
  it('puts nothing about the answer into the page before it is checked', async () => {
    const secrets = ['BiMatDapAn', 'BiMatGiai', 'BiMatTu', 'BiMatCu'];
    const { actor, sent } = practise([
      item('q1', { type: 'TypedAnswer', options: [], correctAnswers: [secrets[0]], explanation: secrets[1], wordText: secrets[2], givenAnswer: secrets[3] }),
      item('q2'),
    ], { [answersOf('q1')]: graded(false, { correctAnswers: [secrets[0]], explanation: secrets[1] }) });
    const input = await screen.findByRole('textbox');
    // What a browser needs to send a choice with Enter, which jsdom does not check.
    expect(button('Kiểm tra')).toHaveAttribute('type', 'submit');
    // Everything, with attributes and hidden elements.
    const html = () => document.documentElement.outerHTML;
    for (const secret of secrets) expect(html()).not.toContain(secret);
    expect(button('Kiểm tra')).toBeDisabled();
    await actor.type(input, 'xin chào');
    for (const secret of secrets) expect(html()).not.toContain(secret);

    await actor.click(button('Kiểm tra'));
    const outcome = await screen.findByText('Sai.');
    expect(outcome.closest('[role=status]')).toHaveFocus();
    for (const secret of secrets.slice(0, 3)) expect(html()).toContain(secret);
    expect(sent(answersOf('q1'))[0].body).toMatchObject({ answer: 'xin chào', revision: 'r-q1' });

    // The next one starts as closed: for a choice, no option may stand out.
    await actor.click(button('Câu tiếp'));
    expect(screen.getByText('Đề q2')).toBeInTheDocument();
    expect(html()).not.toContain('Giải q2');
    expect(screen.queryByText(/Đáp án|Bạn chọn|Bạn trả lời|lần trước/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked)).toEqual([]);
    expect(new Set(screen.getAllByRole('radio').map((radio) => radio.closest('label')!.className)).size).toBe(1);
  });

  it('goes through a session with the keyboard, and sums it up', async () => {
    at(NOW);
    const { actor, routes, sent } = practise([item('q1'), item('q2'), item('q3'), item('q4')], {
      [answersOf('q1')]: graded(true), [answersOf('q2')]: graded(true, { hasLeft: true, rightCount: 2 }), [answersOf('q3')]: graded(false),
    }, { dueCount: 25 });
    await screen.findByText('Đề q1');
    for (const [answer, verdict] of [
      ['Hai', new RegExp(`Đúng\\. Làm đúng lần nữa sau ${clockText('2026-12-31T13:00:00Z')} thì câu rời sổ`)],
      ['Hai', /Đúng\. Câu này đã rời sổ/], ['Một', /Sai\. Câu này ở lại sổ/],
    ] as const) {
      act(() => screen.getByRole('radio', { name: new RegExp(answer) }).focus());
      await actor.keyboard(' ');
      await actor.tab();
      expect(button('Bỏ qua')).toHaveFocus();
      await actor.tab();
      await actor.keyboard('{Enter}');
      // The focus is where the result can be read, and the next stop goes on.
      await waitFor(() => expect(document.activeElement).toHaveTextContent(verdict));
      expect(document.activeElement).toHaveAttribute('role', 'status');
      expect(screen.getByText('Vì hai là hai.')).toBeInTheDocument();
      await actor.tab();
      expect(button('Câu tiếp')).toHaveFocus();
      await actor.keyboard('{Enter}');
    }
    // Skipped: nothing is sent.
    expect(screen.getByText('Đề q4')).toBeInTheDocument();
    await actor.click(button('Bỏ qua'));
    expect(sent(answersOf('q4'))).toEqual([]);

    expect(await screen.findByRole('heading', { name: 'Xong phiên này' })).toHaveFocus();
    for (const text of ['Đúng 2/3 câu đã kiểm tra.', '1 câu đã rời sổ.', 'Còn 23 câu cần làm lại.']) expect(screen.getByText(text)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('%');
    routes[PRACTICE] = book([item('q9')]);
    await actor.click(button('Làm tiếp'));
    expect(await screen.findByText('Đề q9')).toBeInTheDocument();
    expect(sent(PRACTICE)).toHaveLength(2);
  });

  it.each([
    ['a lost answer', () => { throw new TypeError('Failed to fetch'); }],
    ['an error of the server', failure(503)],
  ])('after %s keeps the answer and sends it again with the same id, but only when asked', async (_, broken) => {
    const { actor, routes, sent } = practise([item('q1'), item('q2')], { [answersOf('q1')]: broken });
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    expect(await screen.findByRole('alert')).toHaveTextContent('không bị tính hai lần');
    // Another answer would look as if it counted.
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Hai/ })).toBeChecked();
    act(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); });
    expect(sent(answersOf('q1'))).toHaveLength(1);

    routes[answersOf('q1')] = graded(true);
    await actor.click(button('Gửi lại'));
    expect(await screen.findByText('Đúng.')).toBeInTheDocument();
    const [first, second] = sent(answersOf('q1')).map(({ body }) => body as CheckMistakeInput);
    expect(second).toEqual(first);
    expect(first.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4/);
  });

  it('sends and counts a double click once, and cannot skip what is being sent', async () => {
    const { actor, sent } = practise([item('q1'), item('q2')], { [answersOf('q1')]: graded(true) });
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    const [check, skip] = [button('Kiểm tra'), button('Bỏ qua')];
    // All before the page shows that something is being sent.
    act(() => { check.click(); check.click(); skip.click(); });
    expect(await screen.findByText('Đúng.')).toBeInTheDocument();
    expect(sent(answersOf('q1'))).toHaveLength(1);
    await actor.click(button('Câu tiếp'));
    await actor.click(button('Bỏ qua'));
    expect(await screen.findByText('Đúng 1/1 câu đã kiểm tra.')).toBeInTheDocument();
  });

  it('shows a new passage first on a low screen, then the question or its result', async () => {
    const scrolledTo = vi.spyOn(Element.prototype, 'scrollIntoView');
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const passage = (id: string) => ({ id, title: null, content: `Bài đọc ${id}`, source: null });
    const { actor } = practise([item('q1', { passageId: 'p-1' }), item('q2', { passageId: 'p-1' }), item('q3', { passageId: 'p-2' })], {
      [answersOf('q1')]: graded(true),
    }, { passages: [passage('p-1'), passage('p-2')] });
    const field = () => screen.getByRole('radio', { name: /Hai/ }).closest('fieldset');

    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    expect(scrolledTo).not.toHaveBeenCalled();
    await actor.click(button('Kiểm tra'));
    const outcome = (await screen.findByText('Đúng.')).closest('[role=status]');
    expect(outcome).toHaveFocus();
    expect(scrolledTo.mock.contexts).toEqual([outcome]);
    await actor.click(button('Câu tiếp'));
    expect(field()).toHaveFocus();
    expect(scrolledTo.mock.contexts).toEqual([outcome, field()]);
    await actor.click(button('Bỏ qua'));
    expect(screen.getByText('Bài đọc p-2')).toBeInTheDocument();
    expect(field()).toHaveFocus();
    expect(scrolledTo).toHaveBeenCalledTimes(2);
    // Focus alone would scroll as well.
    const own = focus.mock.calls.filter((_, i) => (focus.mock.contexts[i] as Element).matches('fieldset, [role=status]'));
    expect(own).toEqual(Array(4).fill([{ preventScroll: true }]));
  });

  it('does not take the first passage for an old one when React runs effects twice', () => {
    const scrolledTo = vi.spyOn(Element.prototype, 'scrollIntoView');
    function Page() {
      const ref = useRef<HTMLDivElement>(null);
      const showQuestion = useShowQuestion();
      useEffect(() => showQuestion(ref.current!, 'p-1'), []);
      return <div ref={ref} tabIndex={-1} />;
    }
    render(<StrictMode><Page /></StrictMode>);
    expect(scrolledTo).not.toHaveBeenCalled();
  });

  it('lets a question that cannot be sent be skipped, and never sends it again', async () => {
    const { actor, sent } = practise([item('q1'), item('q2')], { [answersOf('q1')]: failure(500), [answersOf('q2')]: graded(true) });
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    await screen.findByRole('button', { name: 'Gửi lại' });
    await actor.click(button('Bỏ qua'));
    expect(screen.getByText('Đề q2')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeEnabled();
    await actor.click(screen.getByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    await actor.click(await screen.findByRole('button', { name: 'Xem kết quả' }));
    expect(await screen.findByText('Đúng 1/1 câu đã kiểm tra.')).toBeInTheDocument();
    expect(sent(answersOf('q1'))).toHaveLength(1);
    // Another question, another answer.
    expect((sent(answersOf('q2'))[0].body as CheckMistakeInput).id).not.toBe((sent(answersOf('q1'))[0].body as CheckMistakeInput).id);
  });

  it.each([
    // Still to do, unlike one that is gone.
    [409, 'Câu này vừa được người dạy sửa. Bạn làm lại ở phiên sau nhé.', 24],
    [404, 'Câu này không còn trong sổ.', 23],
  ])('goes on after a %s', async (status, text, remaining) => {
    const { actor } = practise([item('q1'), item('q2')], { [answersOf('q1')]: failure(status), [answersOf('q2')]: graded(true) }, { dueCount: 25 });
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByText('Giải q1')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bỏ qua' })).not.toBeInTheDocument();
    await actor.click(button('Câu tiếp'));
    expect(screen.getByText('Đề q2')).toBeInTheDocument();
    await actor.click(screen.getByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    await actor.click(await screen.findByRole('button', { name: 'Xem kết quả' }));
    expect(await screen.findByText('Đúng 1/1 câu đã kiểm tra.')).toBeInTheDocument();
    expect(screen.getByText(`Còn ${remaining} câu cần làm lại.`)).toBeInTheDocument();
  });

  it('holds back an answer that is no number once', async () => {
    const { actor, sent } = practise([item('q1', { type: 'NumberAnswer', options: [], correctAnswers: ['0,5'] })], { [answersOf('q1')]: graded(false) });
    await actor.type(await screen.findByRole('textbox'), 'nửa{Enter}');
    expect(screen.getByText(/Chưa đọc được thành số/)).toBeInTheDocument();
    expect(sent(answersOf('q1'))).toEqual([]);
    await actor.click(button('Kiểm tra'));
    expect(await screen.findByText('Sai.')).toBeInTheDocument();
  });

  it('shows the passage next to its questions, and only the course that was asked for', async () => {
    open('/mistakes/practice?course=c-1', {
      [PRACTICE]: book([item('q1', { passageId: 'p-1' }), item('q2', { passageId: 'p-1' })], { passages: [{ id: 'p-1', title: null, content: 'Bài đọc dài', source: null }] }),
    });
    expect(await screen.findByRole('region', { name: 'Đoạn văn cho câu 1 đến 2' })).toHaveTextContent('Bài đọc dài');
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((url) => url.includes('practice'))).toEqual([expect.stringContaining('courseId=c-1')]);
  });

  it('comes back to the book, which has been loaded again', async () => {
    const { actor, routes, sent } = open('/mistakes', { [BOOK]: book([item('q1')]), [PRACTICE]: book([item('q1')]), [answersOf('q1')]: graded(true, { hasLeft: true }) });
    await actor.click(await screen.findByRole('link', { name: 'Làm lại' }));
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    await actor.click(button('Kiểm tra'));
    routes[BOOK] = book([], { rememberedCount: 1 });
    await actor.click(await screen.findByRole('button', { name: 'Xem kết quả' }));
    expect(screen.queryByRole('button', { name: 'Làm tiếp' })).not.toBeInTheDocument();
    await actor.click(button('Về Sổ câu sai'));
    expect(await screen.findByText(/bạn đã nhớ hết 1 câu/)).toBeInTheDocument();
    expect(sent(BOOK)).toHaveLength(2);
  });

  it('says so when nothing is due', async () => {
    practise([]);
    expect(await screen.findByText('Không có câu nào cần làm lại lúc này.')).toBeInTheDocument();
  });

  it('explains itself with an older API', async () => {
    open('/mistakes/practice');
    expect(await screen.findByText(/chưa làm lại câu sai được/)).toBeInTheDocument();
  });
});

describe('Elsewhere', () => {
  const summary = (dueCount: number, nextDueAt: string | null = null) => ({ total: 12, dueCount, nextDueAt, serverNow: NOW });

  it('says on the home page how many are due, and nothing when none is', async () => {
    open('/', { [SUMMARY]: summary(12) });
    expect(await screen.findByRole('link', { name: 'Bạn có 12 câu sai cần làm lại' })).toHaveAttribute('href', '/mistakes');
    expect(screen.getAllByRole('link', { name: 'Câu sai' })).toHaveLength(2);
  });

  it.each([['none is due', summary(0)], ['the server fails', failure(500)]])('says nothing when %s', async (_, answer) => {
    const { sent } = open('/', { [SUMMARY]: answer });
    await waitFor(() => expect(sent(SUMMARY).length).toBeGreaterThan(0));
    await screen.findByText('Bạn chưa vào khóa học nào');
    expect(screen.queryByText(/câu sai cần làm lại/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Câu sai' })).toHaveLength(2);
  });

  it('hides the menu item once the home page has met an older API', async () => {
    open('/');
    await screen.findByRole('heading', { name: 'Chào Moi' });
    await waitFor(() => expect(screen.queryAllByRole('link', { name: 'Câu sai' })).toEqual([]));
    expect(screen.getAllByRole('link', { name: 'Ôn tập' }).length).toBeGreaterThan(0);
  });

  it('asks nothing from the menu, and does not show it to a guest', async () => {
    const { sent } = open('/profile');
    expect(await screen.findAllByRole('link', { name: 'Câu sai' })).toHaveLength(2);
    expect([...sent(SUMMARY), ...sent(BOOK)]).toEqual([]);
    act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Câu sai' })).not.toBeInTheDocument());
  });

  const lesson = {
    id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa', title: 'Bài 1', contentMarkdown: '', orderIndex: 1,
    isCompleted: false, previousLessonId: null, nextLessonId: null, language: null, words: [],
    quiz: { questionCount: 1, passPercent: 50, passed: false, bestScorePercent: null, attemptCount: 0, timeLimitMinutes: null },
  };
  it.each([
    ['Learner', 0, true], ['Learner', 1, false],
    // It may be their own course, whose mistakes do not count.
    ['Author', 0, false],
  ])('the result of a quiz leads a %s with %i right answers to the book: %s', async (role, correctCount, isShown) => {
    const { actor } = open('/lessons/l-1/quiz', {
      'GET /api/lessons/l-1': lesson,
      'GET /api/lessons/l-1/quiz': { passPercent: 50, language: null, timeLimitMinutes: null, passages: [], questions: [{ id: 'q1', type: 'SingleChoice', prompt: 'Đề', audioText: null, options: ['Một', 'Hai'], passageId: null }] },
      'POST /api/lessons/l-1/quiz/attempts': {
        correctCount, totalCount: 1, scorePercent: correctCount * 100, passed: false, passPercent: 50,
        results: [{ questionId: 'q1', isCorrect: correctCount === 1, correctAnswers: ['Hai'], explanation: null }],
      },
    }, role as string);
    await actor.click(await screen.findByRole('radio', { name: /Hai/ }));
    await actor.click(button('Nộp bài'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    await screen.findByText(/Đúng \d\/1 câu/);
    expect(screen.queryAllByRole('link', { name: 'Sổ câu sai' })).toHaveLength(isShown ? 1 : 0);
  });

  it.each([
    [1, null, 1], [1, '2027-01-02T00:00:00Z', 0], [3, null, 0],
  ])('the result of homework with %i of 3 right whose answers open at %s has %i links to the book', async (correctCount, answersOpenAt, links) => {
    open('/assignments/a-1/result', {
      'GET /api/assignments/a-1/result': {
        language: null, answersOpenAt, serverNow: NOW, answers: [], passages: [],
        attempt: { id: 'x', lessonId: null, lessonTitle: 'Tuần 1', submittedAt: NOW, correctCount, totalCount: 3, scorePercent: 33, passed: false, isLatest: true },
      },
    });
    await screen.findByText(new RegExp(`Đúng ${correctCount}/3 câu`));
    expect(screen.queryAllByRole('link', { name: 'Sổ câu sai' })).toHaveLength(links);
  });
});
