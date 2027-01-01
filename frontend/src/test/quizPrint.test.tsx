// LỊCH SỬ THAY ĐỔI
// 2027-01-01: không in bản cũ trong cache; tải lại hình có giới hạn giờ và không mở nút "In" sớm; tên đề trống, cỡ chữ to
// 2027-01-01: tạo file, in đề: không lộ đáp án, hình lỗi, câu nghe, nháp chưa lưu, tên file PDF, quyền, phiên

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_UNAUTHORIZED_EVENT } from '@/api/client';
import { quizFormDraftKey } from '@/lib/authorDraft';
import { toQuizBase, toQuizForm } from '@/lib/quizForm';
import { arrangePaper, columnsFor } from '@/lib/quizPaper';
import { closeApp, openApp, QUIZ_API, typedQuestion, where } from '@/test/quizEditor';
import type { ManageQuiz } from '@/types/api';

const URL = '/manage/courses/c-1/lessons/l-1/print';
const PICTURE = `/images/${'a'.repeat(32)}.png`;
const quiz: ManageQuiz = {
  version: 3, passPercent: 80, timeLimitMinutes: 45,
  passages: [{ id: 'p-1', title: 'Passage title', content: 'Passage text', source: null }],
  questions: [
    {
      id: 'q-1', type: 'SingleChoice', prompt: 'Choose [u]one[/u]', audioText: null, options: ['alpha', 'beta', 'gamma'], answers: ['beta'],
      explanation: 'SecretWhy', wordText: 'SecretWord', passageId: null,
    },
    { ...typedQuestion('q-2', 'p-1'), answers: ['SecretTyped'], audioText: 'SecretAudio' },
    { ...typedQuestion('q-3', 'p-1'), type: 'NumberAnswer', answers: ['4242'], prompt: `See ![Graph](${PICTURE})` },
  ],
};

/** jsdom loads nothing: every picture works, except those of this set. */
const broken = new Set<string>();
/** Neither comes nor fails. */
const hanging = new Set<string>();
class FakeImage {
  onload?: () => void;
  onerror?: () => void;
  set src(url: string) {
    if (hanging.has(url)) return;
    setTimeout(() => (broken.has(url) ? this.onerror?.() : this.onload?.()), 150);
  }
}

const print = vi.fn();
const open = (extra = {}) => openApp(URL, { [`GET ${QUIZ_API}`]: quiz, ...extra });
const printButton = () => screen.findByRole('button', { name: 'In' });
const ready = async () => {
  await waitFor(async () => expect(await printButton()).toBeEnabled());
  return screen.getByRole('region', { name: 'Xem trước bản in' });
};
const choose = (name: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });

beforeEach(() => {
  broken.clear();
  hanging.clear();
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  window.print = print;
  print.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  closeApp();
});

describe('The printed exam', () => {
  it('has the questions but nothing that gives an answer away, not even hidden', async () => {
    open();
    const paper = await ready();
    expect(paper).toHaveTextContent('Thời gian làm bài: 45 phút');
    expect(paper).toHaveTextContent('Họ tên: Lớp: Điểm:');
    expect(paper).toHaveTextContent('Câu 1. Choose one');
    expect(paper.querySelector('u')).toHaveTextContent('one');
    expect(paper).toHaveTextContent('Đọc đoạn văn và trả lời câu 2 đến 3.');
    expect(paper).toHaveTextContent('Câu 2. (câu nghe) q-2');
    expect(document.documentElement.innerHTML).not.toMatch(/Secret|4242/);
    fireEvent.click(await printButton());
    expect(print).toHaveBeenCalledOnce();
  });

  it('prints the answers on a page of their own when asked to', async () => {
    open();
    await ready();
    choose('Phần đáp án', 'table');
    await ready();
    const sheet = screen.getByRole('region', { name: 'Đáp án' });
    expect(sheet).toHaveClass('break-before-page');
    expect(sheet).toHaveTextContent('1. B');
    expect(sheet).toHaveTextContent('Câu 2: SecretAudio');
    expect(sheet).toHaveTextContent('Câu 2: SecretTyped');
    expect(sheet).toHaveTextContent('Câu 3: 4242');
    expect(sheet).not.toHaveTextContent('SecretWhy');
    choose('Phần đáp án', 'explained');
    await ready();
    expect(screen.getByRole('region', { name: 'Đáp án' })).toHaveTextContent('SecretWhy');
    expect(document.documentElement.innerHTML).not.toContain('SecretWord');
    expect(screen.getByRole('region', { name: 'Đề' })).not.toHaveTextContent(/Secret|4242/);
  });

  it('changes the title, the time and the name line only on paper', async () => {
    const before = document.title;
    const { calls } = open();
    const paper = await ready();
    expect(document.title).toBe('Bài 1');
    fireEvent.change(screen.getByRole('textbox', { name: /Tên đề/ }), { target: { value: 'Đề số 2' } });
    expect(paper).toHaveTextContent('Đề số 2');
    expect(document.title).toBe('Đề số 2');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Thời gian/ }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(paper).not.toHaveTextContent(/Thời gian|Họ tên/);
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
    expect(document.head.innerHTML + document.body.innerHTML).toContain('@page');

    fireEvent.click(screen.getByRole('link', { name: 'Quay lại' }));
    await waitFor(() => expect(where()).toBe('/manage/courses/c-1?lesson=l-1&tab=quiz'));
    expect(document.title).toBe(before);
    expect(document.head.innerHTML + document.body.innerHTML).not.toContain('@page');
  });

  it('waits for the pictures, and says where one is missing', async () => {
    broken.add(PICTURE);
    open();
    expect(await printButton()).toBeDisabled();
    await ready();
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được hình ở: Câu 3.');
    broken.clear();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại hình' }));
    expect(await printButton()).toBeDisabled();
    await ready();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays locked until the pictures are back, also when the size changes meanwhile', async () => {
    const answers: (() => void)[] = [];
    broken.add(PICTURE);
    open({ [`GET ${PICTURE}`]: () => new Promise((resolve) => answers.push(() => resolve(new Response('png')))) });
    await ready();
    broken.clear();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại hình' }));
    // The button is gone, and with it the focus would be.
    expect(screen.getByText('Đang tải hình và font chữ...')).toHaveFocus();
    await waitFor(() => expect(answers).toHaveLength(1));
    choose('Cỡ chữ', 'large');
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(await printButton()).toBeDisabled();
    answers[0]();
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    // Only the last one may unlock it.
    expect(await printButton()).toBeDisabled();
    answers[1]();
    await ready();
    expect(answers).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await printButton()).toHaveFocus();
    choose('Cỡ chữ', '');
    await ready();
    expect(answers).toHaveLength(2);
  });

  it('waits 30 seconds at most, the first time and again', async () => {
    broken.add(PICTURE);
    open({ [`GET ${PICTURE}`]: () => new Promise(() => {}) });
    await ready();
    hanging.add(PICTURE);
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    vi.useFakeTimers();
    const button = screen.getByRole('button', { name: 'In' });
    for (const again of [() => choose('Cỡ chữ', 'large'), () => fireEvent.click(screen.getByRole('button', { name: 'Tải lại hình' }))]) {
      again();
      await act(() => vi.advanceTimersByTimeAsync(29_000));
      expect(button).toBeDisabled();
      await act(() => vi.advanceTimersByTimeAsync(1_500));
      expect(button).toBeEnabled();
      expect(screen.getByRole('alert')).toHaveTextContent('Không tải được hình ở: Câu 3.');
    }
    expect(screen.getByRole('button', { name: 'Tải lại hình' })).toHaveFocus();
  });

  it('has no colon without a title, and wider answer cells for large letters', async () => {
    open();
    await ready();
    choose('Phần đáp án', 'table');
    fireEvent.change(screen.getByRole('textbox', { name: /Tên đề/ }), { target: { value: ' ' } });
    expect(screen.getByRole('heading', { name: 'Đáp án' })).toBeInTheDocument();
    const cells = () => screen.getByText('B').closest('ul');
    expect(cells()).toHaveClass('grid-cols-10');
    choose('Cỡ chữ', 'large');
    expect(cells()).toHaveClass('grid-cols-8');
    expect(cells()).not.toHaveClass('grid-cols-10');
    choose('Phần đáp án', 'explained');
    expect(screen.getByRole('table')).toHaveClass('table-fixed');
  });

  it('tells beforehand which questions are listening ones', async () => {
    open();
    await ready();
    expect(screen.getByText(/Đề có 1 câu nghe \(câu 2\).*hiện đang chọn không in/)).toBeInTheDocument();
  });

  it('makes only a formula smaller that is wider than what it stands in', () => {
    const paper = document.createElement('div');
    paper.innerHTML = ['wide', 'fits'].map((id) => `<p><b><span id="${id}" class="formula"><i class="base"></i><i class="base"></i></span></b></p>`).join('');
    document.body.append(paper);
    for (const p of paper.querySelectorAll('p')) Object.defineProperty(p, 'clientWidth', { value: 200 });
    const parts = [...paper.querySelectorAll('.base')];
    [90, 400, 190, 200].forEach((width, index) => {
      parts[index].getBoundingClientRect = () => ({ width }) as DOMRect;
    });
    const sizes = () => [...paper.querySelectorAll<HTMLElement>('.formula')].map(({ style }) => style.fontSize);
    arrangePaper(paper);
    expect(sizes()).toEqual(['49%', '']);
    // There is room now.
    parts[1].getBoundingClientRect = () => ({ width: 100 }) as DOMRect;
    arrangePaper(paper);
    expect(sizes()).toEqual(['', '']);
    paper.remove();
  });

  it('chooses as many columns as the widest option leaves room for', () => {
    expect([30, 40, 80, 90].map((widest) => columnsFor(172, 4, widest))).toEqual([4, 4, 2, 1]);
  });
});

describe('What it prints', () => {
  const note = /còn bản nháp chưa lưu/;
  const keepDraft = (prompt: string) => {
    const form = toQuizForm(quiz);
    const content = { ...form, questions: form.questions.map((d, i) => (i === 0 ? { ...d, prompt } : d)) };
    const text = JSON.stringify({ savedAt: Date.now(), owner: 'other', base: toQuizBase(quiz), content });
    localStorage.setItem(quizFormDraftKey('u-1', 'l-1'), text);
    return text;
  };

  const old: ManageQuiz = { ...quiz, timeLimitMinutes: 30, passages: [], questions: [{ ...typedQuestion('q-0', null), prompt: 'Old question' }] };
  const go = (url: string) =>
    act(() => {
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  const homework = (title: string) => ({
    id: 'a-1', courseId: 'c-1', title, note: null, dueAt: '2099-01-01T00:00:00Z', maxAttempts: 1, allowLate: true,
    showAnswersAfterDue: false, isForWholeClass: true, learnerIds: [], assignedAt: null, version: 1, questionCount: 1, learnersWithAttempts: 0,
  });
  const HOMEWORK = '/api/manage/assignments/a-1';
  /** Each has shown the old quiz before, and so it is in the cache. */
  const places = [
    {
      name: 'a lesson', url: URL, api: QUIZ_API,
      showOld: async () => {
        const app = openApp('/manage/courses/c-1?lesson=l-1&tab=quiz', { [`GET ${QUIZ_API}`]: old });
        await screen.findByText('Old question');
        return app;
      },
    },
    {
      name: 'homework', url: '/manage/courses/c-1/homework/a-1/print', api: `${HOMEWORK}/quiz`,
      showOld: async () => {
        const app = openApp('/manage/courses/c-1/homework/a-1/print', { [`GET ${HOMEWORK}`]: homework('Đề luyện'), [`GET ${HOMEWORK}/quiz`]: old });
        expect(await ready()).toHaveTextContent('Old question');
        go('/join');
        // Forgotten a moment after it is closed.
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
        return app;
      },
    },
  ];

  it.each(places)('is what the server has now, never what was shown before: $name', async ({ url, api, showOld }) => {
    const { routes, calls } = await showOld();
    let answer!: (quiz: ManageQuiz) => void;
    routes[`GET ${api}`] = () => new Promise((resolve) => (answer = resolve));
    go(url);
    expect(await screen.findByText('Đang tải đề...')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
    expect(screen.queryByText(/Old question/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'In' })).not.toBeInTheDocument();
    await act(async () => answer(quiz));
    const paper = await ready();
    expect(paper).toHaveTextContent('Thời gian làm bài: 45 phút');
    expect(paper).toHaveTextContent('Choose one');
    expect(screen.getByRole('spinbutton', { name: /Thời gian/ })).toHaveValue(45);

    // From then on it stays as it is.
    const count = calls.length;
    routes[`GET ${api}`] = old;
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(calls.slice(count).map((c) => c.path)).not.toContain(api);
    expect(paper).toHaveTextContent('Choose one');
  });

  it.each(places)('is nothing when it cannot be loaded, also with an old one: $name', async ({ url, api, showOld }) => {
    const { routes } = await showOld();
    routes[`GET ${api}`] = () => new Response('{}', { status: 500 });
    go(url);
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'In' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Old question/)).not.toBeInTheDocument();
  });

  const titles = [
    { name: 'a lesson', url: URL, api: '/api/manage/courses/c-1', first: 'Bài 1' },
    { name: 'homework', url: places[1].url, api: HOMEWORK, first: 'Đề luyện' },
  ];
  it.each(titles)('has the newest title until another one is typed: $name', async ({ url, api, first }) => {
    const { routes } = openApp(url, {
      [`GET ${QUIZ_API}`]: quiz, [`GET ${HOMEWORK}`]: homework('Đề luyện'), [`GET ${HOMEWORK}/quiz`]: quiz,
    });
    await ready();
    const field = () => screen.getByRole('textbox', { name: /Tên đề/ });
    expect(field()).toHaveValue(first);
    const renamed = JSON.parse(JSON.stringify(routes[`GET ${api}`]).replace(`"${first}"`, '"Tên mới"'));
    let answer!: (found: unknown) => void;
    const reopen = async () => {
      routes[`GET ${api}`] = () => new Promise((resolve) => (answer = resolve));
      go('/join');
      go(url);
      await ready();
    };
    await reopen();
    await act(async () => answer(renamed));
    await waitFor(() => expect(field()).toHaveValue('Tên mới'));
    expect(screen.getByRole('region', { name: 'Đề' })).toHaveTextContent('Tên mới');
    expect(document.title).toBe('Tên mới');

    await reopen();
    fireEvent.change(field(), { target: { value: 'Của tôi' } });
    await act(async () => answer(JSON.parse(JSON.stringify(renamed).replace('Tên mới', 'Tên khác'))));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(field()).toHaveValue('Của tôi');
    expect(document.title).toBe('Của tôi');
  });

  it('is the saved quiz, and it says so when there is a draft', async () => {
    const text = keepDraft('Changed');
    open();
    const paper = await ready();
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(paper).not.toHaveTextContent('Changed');
    expect(localStorage.getItem(quizFormDraftKey('u-1', 'l-1'))).toBe(text);
  });

  it('says nothing about a draft that is the same', async () => {
    keepDraft(quiz.questions[0].prompt);
    open();
    await ready();
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it('is nothing without a quiz, or for someone else\'s course', async () => {
    open({ [`GET ${QUIZ_API}`]: () => new Response('{}', { status: 404 }) });
    expect(await screen.findByText('Bài này chưa có đề đã lưu để in.')).toBeInTheDocument();
    closeApp();
    document.body.innerHTML = '';
    const refused = () => new Response(JSON.stringify({ detail: 'Bạn không có quyền.' }), { status: 403 });
    open({ [`GET ${QUIZ_API}`]: refused, 'GET /api/manage/courses/c-1': refused });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'In' })).not.toBeInTheDocument();
  });

  it('is not for learners, and ends with the session', async () => {
    open({ 'GET /api/auth/me': { id: 'u-2', email: 'l@example.test', displayName: 'L', role: 'Learner', createdAt: '2026-01-01T00:00:00Z' } });
    expect(await screen.findByText(/Không có quyền truy cập/)).toBeInTheDocument();
    closeApp();
    document.body.innerHTML = '';
    open();
    await ready();
    act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
    await waitFor(() => expect(where()).toBe('/login'));
  });

  it('can be opened from the lesson and the results', async () => {
    openApp('/manage/courses/c-1?lesson=l-1&tab=quiz', { [`GET ${QUIZ_API}`]: quiz });
    fireEvent.click(await screen.findByRole('link', { name: 'In đề' }));
    await ready();
    fireEvent.click(screen.getByRole('link', { name: 'Quay lại' }));
    await waitFor(() => expect(where()).toBe('/manage/courses/c-1?lesson=l-1&tab=quiz'));
  });
});
