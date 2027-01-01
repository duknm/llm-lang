// LỊCH SỬ THAY ĐỔI
// 2027-01-01: tạo file, in đề: không lộ đáp án, hình lỗi, câu nghe, nháp chưa lưu, tên file PDF, quyền, phiên

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_UNAUTHORIZED_EVENT } from '@/api/client';
import { quizFormDraftKey } from '@/lib/authorDraft';
import { toQuizBase, toQuizForm } from '@/lib/quizForm';
import { columnsFor } from '@/lib/quizPaper';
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
class FakeImage {
  onload?: () => void;
  onerror?: () => void;
  set src(url: string) {
    setTimeout(() => (broken.has(url) ? this.onerror?.() : this.onload?.()), 60);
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
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  window.print = print;
  print.mockReset();
});
afterEach(() => {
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

  it('tells beforehand which questions are listening ones', async () => {
    open();
    await ready();
    expect(screen.getByText(/Đề có 1 câu nghe \(câu 2\).*hiện đang chọn không in/)).toBeInTheDocument();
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
