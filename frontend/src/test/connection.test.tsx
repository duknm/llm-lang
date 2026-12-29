// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nút Đăng xuất và logo có cả ở đầu trang điện thoại lẫn cột menu trái
// 2026-12-24: ca không tự gửi lại dùng đường dẫn riêng, vì cache của App chung cho cả file
// 2026-12-23: tạo file, API ngủ hoặc mất kết nối: phiên đăng nhập, timeout, dòng báo chờ

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';
import { apiClient, ConnectionError, getStoredToken, setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { User } from '@/types/api';

const me: User = {
  id: 'u-1',
  email: 'user@example.test',
  displayName: 'Moi',
  role: 'Learner',
  createdAt: '2026-01-01T00:00:00Z',
};

const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
const never = () => new Promise(() => {});
const SLOW_TEXT = 'Máy chủ đang khởi động, có thể mất khoảng 1 phút';

/** Only the timers of the app: waiting in tests keeps working because the fake clock also follows the real one. */
const useFakeClock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function openApp(path: string, routes: Record<string, unknown>) {
  const calls = fakeApi({ 'GET /api/courses': [], 'GET /api/word-lists': [], ...routes });
  window.history.pushState({}, '', path);
  render(<App />);
  return { count: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route).length };
}

function logIn() {
  fireEvent.change(screen.getByPlaceholderText(/example\.com/), { target: { value: 'user@example.test' } });
  fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: 'fake-password' } });
  fireEvent.click(document.querySelector('form button[type="submit"]')!);
}

beforeEach(() => setStoredToken('old-token'));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Stored session when the API cannot check it', () => {
  it('ends on 401', async () => {
    openApp('/review', { 'GET /api/auth/me': problem(401, 'Bạn chưa đăng nhập.') });

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(getStoredToken()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it.each([
    ['no network', noNetwork, 'Không kết nối được máy chủ'],
    ['429', problem(429, 'Quá nhiều yêu cầu.'), 'Quá nhiều yêu cầu.'],
    ['500', problem(500, 'Đã có lỗi xảy ra.'), 'Đã có lỗi xảy ra.'],
  ])('survives %s, and a retry opens the same page', async (_, failure, message) => {
    let answer: () => unknown = failure;
    const { count } = openApp('/review', { 'GET /api/auth/me': () => answer() });

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(getStoredToken()).toBe('old-token');
    expect(window.location.pathname).toBe('/review');
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();

    // Pressing the button again while the first retry is still running sends nothing more.
    let succeed = (_: User) => {};
    answer = () => new Promise((resolve) => (succeed = resolve));
    const retry = screen.getByRole('button', { name: 'Thử lại' });
    act(() => {
      retry.click();
      retry.click();
    });
    fireEvent.click(retry);
    expect(retry).toBeDisabled();
    expect(count('GET /api/auth/me')).toBe(2);

    succeed(me);
    expect(await screen.findByRole('heading', { name: 'Ôn tập' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/review');
  });

  it('ends when the retry answers 401', async () => {
    let answer: () => unknown = noNetwork;
    openApp('/review', { 'GET /api/auth/me': () => answer() });
    await screen.findByRole('alert');

    answer = problem(401, 'Bạn chưa đăng nhập.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
    expect(getStoredToken()).toBeNull();
  });

  it('ends when a retry finds that another tab has logged out', async () => {
    openApp('/review', { 'GET /api/auth/me': noNetwork });
    await screen.findByRole('alert');

    setStoredToken(null);
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
  });

  it('loads what failed together with the session check after a retry', async () => {
    let isDown = true;
    const { count } = openApp('/courses', {
      'GET /api/auth/me': () => (isDown ? problem(500, 'Lỗi')() : me),
      'GET /api/courses': () => (isDown ? problem(404, 'Lỗi')() : []),
    });
    await screen.findByText(/Chưa kết nối được/);
    await waitFor(() => expect(count('GET /api/courses')).toBe(1));

    isDown = false;
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(count('GET /api/courses')).toBe(2));
  });

  it('is replaced by logging in, also while the old check is still running or answers 401 later', async () => {
    let answerOldCheck = (_: Response) => {};
    openApp('/login', {
      'GET /api/auth/me': () => new Promise((resolve) => (answerOldCheck = resolve)),
      'POST /api/auth/login': { accessToken: 'new-token', user: me },
    });
    logIn();
    await waitFor(() => expect(window.location.pathname).toBe('/courses'));
    expect(screen.getAllByTitle('Đăng xuất')[0]).toBeInTheDocument();

    await act(async () => answerOldCheck(problem(401, 'Bạn chưa đăng nhập.')()));

    expect(getStoredToken()).toBe('new-token');
    expect(screen.getAllByTitle('Đăng xuất')[0]).toBeInTheDocument();
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
  });

  it('forgets the connection error after logging in, and logging out leaves none', async () => {
    openApp('/login', {
      'GET /api/auth/me': noNetwork,
      'POST /api/auth/login': { accessToken: 'new-token', user: me },
    });
    expect(await screen.findByText(/Chưa kết nối được/)).toBeInTheDocument();

    logIn();
    await waitFor(() => expect(window.location.pathname).toBe('/courses'));
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByTitle('Đăng xuất')[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
    expect(getStoredToken()).toBeNull();
  });
});

describe('A late 401', () => {
  it('does not remove a token stored after the request was sent', async () => {
    let answer = (_: Response) => {};
    fakeApi({ 'GET /api/courses': () => new Promise((resolve) => (answer = resolve)) });
    const onUnauthorized = vi.fn();
    window.addEventListener('llm:unauthorized', onUnauthorized);
    try {
      const request = apiClient.getCourses();
      setStoredToken('new-token');
      answer(problem(401, 'Bạn chưa đăng nhập.')());

      await expect(request).rejects.toMatchObject({ status: 401 });
      expect(getStoredToken()).toBe('new-token');
      expect(onUnauthorized).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('llm:unauthorized', onUnauthorized);
    }
  });
});

describe('Requests without a complete answer', () => {
  it('fail after 120 seconds, also when only the body is missing', async () => {
    useFakeClock();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
      const body = new ReadableStream({
        start: (stream) => init!.signal!.addEventListener('abort', () => stream.error(new DOMException('Aborted', 'AbortError'))),
      });
      return new Response(body, { status: 200 });
    });
    const onError = vi.fn();
    void apiClient.getCourses().catch(onError);

    await vi.advanceTimersByTimeAsync(118_000);
    expect(onError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ name: 'ConnectionError', isTimeout: true }));
  });

  it('say in Vietnamese what happened, and that a change may have been saved', async () => {
    fakeApi({
      'GET /api/courses': noNetwork,
      'POST /api/auth/login': noNetwork,
      'POST /api/auth/register': noNetwork,
      'DELETE /api/manage/courses/c-1': noNetwork,
    });
    const messageOf = (request: Promise<unknown>) => request.then(() => '', (error: ConnectionError) => error.message);

    expect(await messageOf(apiClient.getCourses())).toBe('Không kết nối được máy chủ. Vui lòng thử lại.');
    expect(await messageOf(apiClient.login('a', 'b'))).toBe('Không kết nối được máy chủ. Vui lòng thử lại.');
    expect(await messageOf(apiClient.register('a', 'b', 'c'))).toContain('chưa chắc thao tác đã được lưu');
    expect(await messageOf(apiClient.deleteCourse('c-1'))).toContain('kiểm tra lại trước khi gửi lại');
  });

  it.each([
    ['are not sent again after a timeout', 'timeout', never, 1],
    ['are sent once more after a network error', 'network', noNetwork, 2],
  ])('%s', async (_, slug, answer, expected) => {
    setStoredToken(null);
    useFakeClock();
    const { count } = openApp(`/courses/${slug}`, { [`GET /api/courses/${slug}`]: answer });

    await advance(121_000);
    await advance(10_000);

    expect(count(`GET /api/courses/${slug}`)).toBe(expected);
  });
});

describe('Notice about slow requests', () => {
  it('shows after 5 seconds and hides when no slow request is left', async () => {
    useFakeClock();
    let answerMe = (_: User) => {};
    let answerCourse = (_: Response) => {};
    openApp('/courses/slow-1', {
      'GET /api/auth/me': () => new Promise((resolve) => (answerMe = resolve)),
      'GET /api/courses/slow-1': () => new Promise((resolve) => (answerCourse = resolve)),
    });
    const notice = screen.getByRole('status');

    await advance(4_000);
    expect(notice).toBeEmptyDOMElement();
    await advance(1_500);
    expect(notice).toHaveTextContent(SLOW_TEXT);

    await act(async () => answerMe(me));
    expect(notice).toHaveTextContent(SLOW_TEXT);
    await act(async () => answerCourse(problem(404, 'Không tìm thấy khóa học.')()));
    await waitFor(() => expect(notice).toBeEmptyDOMElement());
  });

  it('hides after a timeout', async () => {
    setStoredToken(null);
    useFakeClock();
    openApp('/courses/slow-2', { 'GET /api/courses/slow-2': never });
    const notice = screen.getByRole('status');

    await advance(6_000);
    expect(notice).toHaveTextContent(SLOW_TEXT);
    await advance(115_000);
    expect(notice).toBeEmptyDOMElement();
  });
});
