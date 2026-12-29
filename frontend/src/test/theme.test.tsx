// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nút Đăng xuất và logo có cả ở đầu trang điện thoại lẫn cột menu trái
// 2026-12-24: thêm ca localStorage đầy; token của tab dùng tới khi đăng xuất hoặc ghi được vào localStorage
// 2026-12-24: tạo file, nền tối mặc định, lưu lựa chọn nền, trình duyệt chặn localStorage

import { readFileSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';
import { getStoredToken, setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { User } from '@/types/api';

const indexHtml = readFileSync('index.html', 'utf8');
const themeScript = readFileSync('public/theme.js', 'utf8');
const root = document.documentElement;

const me: User = {
  id: 'u-1',
  email: 'user@example.test',
  displayName: 'Moi',
  role: 'Learner',
  createdAt: '2026-01-01T00:00:00Z',
};

const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content');

/** What the browser does before React starts: the real index.html, then the real theme.js. */
function loadPage() {
  cleanup();
  const page = new DOMParser().parseFromString(indexHtml, 'text/html');
  root.className = page.documentElement.className;
  document.head.innerHTML = '';
  page.querySelectorAll('meta').forEach((tag) => document.head.append(tag));
  new Function(themeScript)();
}

function openPage(path = '/') {
  loadPage();
  window.history.pushState({}, '', path);
  render(<App />);
}

/** Logs in through the form. `routes` override the defaults. */
async function logIn(routes: Record<string, unknown> = {}) {
  fakeApi({
    'GET /api/courses': [],
    'GET /api/word-lists': [],
    'POST /api/auth/login': { accessToken: 'tab-token', user: me },
    ...routes,
  });
  openPage('/login');
  fireEvent.change(screen.getByPlaceholderText('ban@example.com'), { target: { value: me.email } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'fake-password' } });
  fireEvent.click(document.querySelector('form button[type="submit"]')!);
  await waitFor(() => expect(window.location.pathname).toBe('/courses'));
}

/** The Authorization header of the last request to `path`. */
function sentToken(path: string) {
  const request = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith(path)).at(-1)?.[1];
  return new Headers(request?.headers).get('Authorization');
}

const isDark = () => root.classList.contains('dark');

beforeEach(() => {
  fakeApi({ 'GET /api/courses': [] });
});

afterEach(() => {
  vi.restoreAllMocks();
  root.className = '';
  document.head.innerHTML = '';
});

describe('Theme', () => {
  it('is dark on the first visit, and nothing is saved until the user chooses', () => {
    openPage();
    expect(isDark()).toBe(true);
    expect(meta('color-scheme')).toBe('dark');
    expect(localStorage.length).toBe(0);
  });

  it('ignores and removes the "light" that older versions saved for everyone', () => {
    localStorage.setItem('llm_theme', 'light');
    openPage();
    expect(isDark()).toBe(true);
    expect(localStorage.getItem('llm_theme')).toBeNull();
  });

  it('saves the choice and keeps it after a reload, in both directions', () => {
    openPage();
    fireEvent.click(screen.getByTitle('Chuyển sang giao diện sáng'));
    expect(isDark()).toBe(false);
    expect(meta('color-scheme')).toBe('light');

    openPage();
    expect(isDark()).toBe(false);

    fireEvent.click(screen.getByTitle('Chuyển sang giao diện tối'));
    openPage();
    expect(isDark()).toBe(true);
  });

  it('puts a chosen light theme on the page before React and the CSS load', () => {
    localStorage.setItem('llm_theme_choice', 'light');
    loadPage();
    expect(isDark()).toBe(false);
    expect(meta('color-scheme')).toBe('light');
    expect(meta('theme-color')).toBe('#FBF6EC');
  });

  it('uses the page color of the palette in the two files that run before the CSS', () => {
    const [, light, dark] = /\bpage: \['(#\w+)', '(#\w+)'\]/.exec(readFileSync('tailwind.config.js', 'utf8'))!;
    expect(themeScript).toContain(`'${light}'`);
    expect(indexHtml).toContain(`name="theme-color" content="${dark}"`);
  });
});

describe('Browser that blocks localStorage', () => {
  let original: PropertyDescriptor;

  beforeEach(() => {
    original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
    // Like the real ones: reading the property itself throws.
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      },
    });
  });

  afterEach(() => {
    setStoredToken(null);
    Object.defineProperty(globalThis, 'localStorage', original);
  });

  it('opens dark and can still change the theme', async () => {
    openPage();
    expect(await screen.findByText('Chưa có khóa học nào được xuất bản.')).toBeInTheDocument();
    expect(isDark()).toBe(true);
    fireEvent.click(screen.getByTitle('Chuyển sang giao diện sáng'));
    expect(isDark()).toBe(false);
  });

  it('logs in, sends the token with requests, and forgets it on logout', async () => {
    await logIn();

    fireEvent.click(screen.getAllByRole('link', { name: 'Ôn tập' })[0]);
    expect(await screen.findByText('Chưa có bộ từ nào.')).toBeInTheDocument();
    expect(sentToken('/api/word-lists')).toBe('Bearer tab-token');

    fireEvent.click(screen.getAllByTitle('Đăng xuất')[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(getStoredToken()).toBeNull();
  });

  it('uses the token of the tab until logout or until a token can be saved', () => {
    setStoredToken('tab-token');
    Object.defineProperty(globalThis, 'localStorage', original);
    expect(getStoredToken()).toBe('tab-token');
    setStoredToken(null);
    expect(getStoredToken()).toBeNull();

    setStoredToken('saved-token');
    expect(getStoredToken()).toBe('saved-token');
    localStorage.clear();
    expect(getStoredToken()).toBeNull();
  });
});

describe('Browser whose localStorage is full', () => {
  beforeEach(() => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setStoredToken(null);
  });

  it('logs in, sends the token with requests, and forgets it on logout', async () => {
    await logIn();
    fireEvent.click(screen.getAllByRole('link', { name: 'Ôn tập' })[0]);
    expect(await screen.findByText('Chưa có bộ từ nào.')).toBeInTheDocument();
    expect(sentToken('/api/word-lists')).toBe('Bearer tab-token');

    fireEvent.click(screen.getAllByTitle('Đăng xuất')[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(getStoredToken()).toBeNull();
  });

  it('forgets the token on a 401', async () => {
    await logIn({ 'GET /api/word-lists': () => new Response('{}', { status: 401 }) });
    fireEvent.click(screen.getAllByRole('link', { name: 'Ôn tập' })[0]);
    await waitFor(() => expect(getStoredToken()).toBeNull());
    expect(sentToken('/api/word-lists')).toBe('Bearer tab-token');
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });

  it('does not leave the token of an earlier session behind', () => {
    vi.restoreAllMocks();
    setStoredToken('old-token');
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    setStoredToken('new-token');
    expect(getStoredToken()).toBe('new-token');
    expect(localStorage.length).toBe(0);
  });

  it('never fails to log out, even when nothing can be removed', () => {
    setStoredToken('tab-token');
    vi.spyOn(localStorage, 'removeItem').mockImplementation(() => {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    });
    expect(() => setStoredToken(null)).not.toThrow();
    expect(getStoredToken()).toBeNull();
  });
});
