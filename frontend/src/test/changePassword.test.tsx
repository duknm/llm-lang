// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, tự đổi mật khẩu; request đang chạy bằng token cũ không làm đăng xuất oan; bị đăng xuất khi đang làm quiz

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { apiClient, AUTH_UNAUTHORIZED_EVENT, getStoredToken, setStoredToken, TOKEN_STORAGE_KEY } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRoute } from '@/test/fakeApi';
import type { User, UserRole } from '@/types/api';

const person = (id: string, displayName: string, role: UserRole = 'Learner'): User => ({
  id, displayName, role, email: `${id}@example.test`, createdAt: '2026-01-01T00:00:00Z',
});
const an = person('u-an', 'An');
const binh = person('u-binh', 'Bình');
/** Like a real token: whose it is can be read. */
const jwt = (user: User, serial: number) => `h.${btoa(JSON.stringify({ sub: user.id, serial }))}.s`;
const OLD = jwt(an, 1);
const NEW = jwt(an, 2);

const PUT = 'PUT /api/users/me/password';
const problem = (status: number, detail = 'Lỗi') => () => new Response(JSON.stringify({ detail }), { status });
const refused = problem(401, 'Bạn chưa đăng nhập.');
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
const pending = () => {
  let answer!: (value?: unknown) => void;
  const promise = new Promise((resolve) => (answer = resolve));
  return { promise, answer };
};
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

async function openProfile(extra: Record<string, FakeRoute> = {}, user = an) {
  const routes: Record<string, FakeRoute> = {
    'GET /api/auth/me': () => (getStoredToken() === jwt(binh, 1) ? binh : user),
    'GET /api/users/me/profile': { user, enrolledCourses: [] },
    'GET /api/courses': [],
    [PUT]: { accessToken: NEW, user },
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', '/profile');
  render(<App />);
  await screen.findByRole('region', { name: 'Đổi mật khẩu' });
  return { routes, sent: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route) };
}

const box = () => within(screen.getByRole('region', { name: 'Đổi mật khẩu' }));
const FIELDS = ['Mật khẩu hiện tại', 'Mật khẩu mới', 'Nhập lại mật khẩu mới'];
const fill = (...values: string[]) =>
  values.forEach((value, i) => fireEvent.change(box().getByLabelText(FIELDS[i]), { target: { value } }));
const values = () => FIELDS.map((name) => box().getByLabelText<HTMLInputElement>(name).value);
const button = () => box().getByRole('button', { name: /^(Đổi mật khẩu|Đang đổi)/ });
const save = () => fireEvent.click(button());
const done = () => box().findByText(/Đã đổi mật khẩu/);
const expectSignedOut = async () => {
  await waitFor(() => expect(window.location.pathname).toBe('/login'));
  expect(getStoredToken()).toBeNull();
};

beforeEach(() => setStoredToken(OLD));
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('Changing the password', () => {
  it('goes on with the new token, on the same page and with the same data', async () => {
    const { sent } = await openProfile();
    expect(FIELDS.map((name) => box().getByLabelText(name).getAttribute('autocomplete'))).toEqual([
      'current-password', 'new-password', 'new-password',
    ]);
    expect(box().getByText(/các thiết bị khác .* sẽ bị đăng xuất/)).toBeInTheDocument();
    fill('old-pass', 'new-pass', 'new-pass');
    save();

    await done();
    expect(sent(PUT).map((c) => c.body)).toEqual([{ currentPassword: 'old-pass', newPassword: 'new-pass' }]);
    expect(getStoredToken()).toBe(NEW);
    expect(values()).toEqual(['', '', '']);
    expect(window.location.pathname).toBe('/profile');
    // An emptied cache would load it again.
    expect(sent('GET /api/users/me/profile')).toHaveLength(1);
  });

  it.each<[string, UserRole, string[], string]>([
    ['is too short', 'Learner', ['old-pass', '12345', '12345'], 'tối thiểu 6 ký tự'],
    ['is too short for an Admin', 'Admin', ['old-pass', 'elevenchars', 'elevenchars'], 'tối thiểu 12 ký tự'],
    ['is repeated wrong', 'Learner', ['old-pass', 'new-pass', 'new-past'], 'không giống nhau'],
    ['is the current one', 'Learner', ['old-pass', 'old-pass', 'old-pass'], 'phải khác mật khẩu hiện tại'],
  ])('sends nothing when the new one %s', async (_, role, typed, message) => {
    const { sent } = await openProfile({}, person('u-an', 'An', role));
    fill(...typed);
    save();
    expect(box().getByRole('alert')).toHaveTextContent(message);
    expect(sent(PUT)).toHaveLength(0);
  });

  it.each([400, 409, 429])('shows why it was refused (%i), and nobody is signed out', async (status) => {
    await openProfile({ [PUT]: problem(status, `Lý do ${status}.`) });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    expect(await box().findByRole('alert')).toHaveTextContent(`Lý do ${status}.`);
    expect(getStoredToken()).toBe(OLD);
    expect(values()).toEqual(['old-pass', 'new-pass', 'new-pass']);
  });

  it('says which password to try when the answer is lost', async () => {
    await openProfile({ [PUT]: noNetwork });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    expect(await box().findByRole('alert')).toHaveTextContent(/đăng nhập bằng mật khẩu mới; không được thì dùng mật khẩu cũ/);
    expect(getStoredToken()).toBe(OLD);
  });

  it('sends a double press once', async () => {
    const answer = pending();
    const { sent } = await openProfile({ [PUT]: () => answer.promise });
    fill('old-pass', 'new-pass', 'new-pass');
    const pressed = button();
    act(() => {
      pressed.click();
      pressed.click();
    });
    await waitFor(() => expect(button()).toHaveTextContent('Đang đổi'));
    save();
    await act(async () => answer.answer({ accessToken: NEW, user: an }));
    await done();
    expect(sent(PUT)).toHaveLength(1);
  });

  it.each([
    ['someone else has logged in', jwt(binh, 1)],
    ['they have logged out', null],
  ])('ignores an answer that comes after %s', async (_, token) => {
    const answer = pending();
    const { sent } = await openProfile({ [PUT]: () => answer.promise });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await waitFor(() => expect(sent(PUT)).toHaveLength(1));
    setStoredToken(token);
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
    await act(async () => answer.answer({ accessToken: NEW, user: an }));
    await settle();
    expect(getStoredToken()).toBe(token);
    if (token) expect(await screen.findByRole('link', { name: /Bình/ })).toBeInTheDocument();
    else expect(window.location.pathname).toBe('/login');
  });

  it('signs out when the token itself is refused', async () => {
    await openProfile({ [PUT]: refused });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await expectSignedOut();
  });
});

describe('A request sent with the old token while the password is changed', () => {
  /** The API as it is after the change: only the new token works. */
  const onlyNew = (answer: unknown) => () => (getStoredToken() === NEW ? answer : refused());

  it('waits for the new token when it is refused, and is sent again', async () => {
    const change = pending();
    const { sent } = await openProfile({
      [PUT]: () => change.promise,
      'GET /api/languages': onlyNew([]),
    });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await waitFor(() => expect(sent(PUT)).toHaveLength(1));
    const other = apiClient.getLanguages();
    await settle();
    expect(getStoredToken()).toBe(OLD);
    expect(window.location.pathname).toBe('/profile');

    await act(async () => change.answer({ accessToken: NEW, user: an }));
    await expect(other).resolves.toEqual([]);
    await done();
    expect(sent('GET /api/languages')).toHaveLength(2);
    expect(getStoredToken()).toBe(NEW);
  });

  it('is sent again at once when it is refused after the new token has come', async () => {
    const late = pending();
    let isFirst = true;
    const { sent } = await openProfile({
      'GET /api/languages': () => {
        if (!isFirst) return [];
        isFirst = false;
        return late.promise;
      },
    });
    const other = apiClient.getLanguages();
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await done();
    late.answer(refused());
    await expect(other).resolves.toEqual([]);
    expect(sent('GET /api/languages')).toHaveLength(2);
    expect(getStoredToken()).toBe(NEW);
  });

  it.each([
    ['the change was refused', problem(400, 'Mật khẩu hiện tại không đúng.')],
    ['the answer of the change was lost', noNetwork],
  ])('signs out when %s: that 401 is a real one', async (_, answer) => {
    const change = pending();
    const { sent } = await openProfile({ [PUT]: () => change.promise.then(answer), 'GET /api/languages': refused });
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await waitFor(() => expect(sent(PUT)).toHaveLength(1));
    const other = apiClient.getLanguages().catch((error) => error.status);
    await settle();
    expect(getStoredToken()).toBe(OLD);
    await act(async () => change.answer());
    await expect(other).resolves.toBe(401);
    await expectSignedOut();
  });

  it('signs out, and is not sent forever, when the new token is refused too', async () => {
    const { sent } = await openProfile({ 'GET /api/languages': refused });
    const other = apiClient.getLanguages().catch((error) => error.status);
    setStoredToken(NEW);
    await expect(other).resolves.toBe(401);
    expect(sent('GET /api/languages')).toHaveLength(2);
    await expectSignedOut();
  });

  it('is not sent again with the token of someone else', async () => {
    const { sent } = await openProfile({ 'GET /api/languages': refused });
    const other = apiClient.getLanguages().catch((error) => error.status);
    setStoredToken(jwt(binh, 1));
    await expect(other).resolves.toBe(401);
    expect(sent('GET /api/languages')).toHaveLength(1);
    expect(getStoredToken()).toBe(jwt(binh, 1));
  });

  it('works in a browser without locks', async () => {
    const { locks } = navigator;
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
    onTestFinished(() => void Object.defineProperty(navigator, 'locks', { value: locks, configurable: true }));
    await openProfile();
    fill('old-pass', 'new-pass', 'new-pass');
    save();
    await done();
    expect(getStoredToken()).toBe(NEW);
  });
});

it('keeps what is being typed when another tab has changed the password', async () => {
  await openProfile();
  fill('half typed');
  setStoredToken(NEW);
  await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
  await settle();
  expect(values()[0]).toBe('half typed');
  expect(getStoredToken()).toBe(NEW);
});

it('signed out during a timed quiz: logging in again brings the answers back', async () => {
  const lesson = {
    id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa', chapterTitle: 'Chương', title: 'Bài 1',
    contentMarkdown: '', orderIndex: 1, language: null, words: [], isCompleted: false,
    quiz: { questionCount: 1, passPercent: 80, bestScorePercent: null, timeLimitMinutes: 10 },
  };
  const quiz = {
    passPercent: 80, timeLimitMinutes: 10, language: null, passages: [],
    questions: [{ id: 'q-1', type: 'TypedAnswer', prompt: 'Câu hỏi', audioText: null, options: [], passageId: null }],
  };
  const calls = fakeApi({
    'GET /api/auth/me': () => (getStoredToken() ? an : refused()),
    'GET /api/lessons/l-1': lesson,
    'GET /api/lessons/l-1/quiz': quiz,
    'POST /api/lessons/l-1/quiz/attempts': refused,
    'POST /api/auth/login': { accessToken: NEW, user: an },
    'GET /api/courses': [],
  });
  window.history.pushState({}, '', '/lessons/l-1/quiz');
  render(<App />);
  const ANSWER = 'Câu trả lời cho câu 1';
  fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu làm bài' }));
  fireEvent.change(await screen.findByRole('textbox', { name: ANSWER }), { target: { value: 'đang làm dở' } });
  fireEvent.click(screen.getByRole('button', { name: /^Đã làm/ }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));

  await expectSignedOut();
  await settle();
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);

  fireEvent.change(screen.getByPlaceholderText(/example\.com/), { target: { value: an.email } });
  fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: 'new-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  await waitFor(() => expect(window.location.pathname).toBe('/lessons/l-1/quiz'));
  const resume = screen.queryByRole('button', { name: /làm bài|làm tiếp/i });
  if (resume) fireEvent.click(resume);
  expect(await screen.findByRole('textbox', { name: ANSWER })).toHaveValue('đang làm dở');
});
