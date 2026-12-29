// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mở thẳng khóa học, vì /manage giờ là danh sách khóa
// 2026-12-29: bản nháp là bài học đang soạn ở đường dẫn mới của khu Quản lý; nút Đăng xuất và logo có cả ở đầu trang điện thoại lẫn cột menu trái
// 2026-12-28: thêm ca đăng xuất từ khung báo lỗi ở /join vẫn giữ mã
// 2026-12-28: khóa mẫu có isEnrolled, vì trang chủ của người đã đăng nhập chỉ hiện khóa của họ
// 2026-12-24: tạo file, phiên đăng nhập khi tab khác đăng xuất, đổi tài khoản hoặc đăng nhập lại

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '@/App';
import { getStoredToken, setStoredToken, TOKEN_STORAGE_KEY } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { User } from '@/types/api';

const person = (id: string, displayName: string): User => ({
  id,
  email: `${id}@example.test`,
  displayName,
  role: 'Author',
  createdAt: '2026-01-01T00:00:00Z',
});
const an = person('u-an', 'An');
const binh = person('u-binh', 'Bình');

/** Like a real token: the API's `sub` claim is readable. */
const jwt = (user: User, serial: number) => `h.${btoa(JSON.stringify({ sub: user.id, serial }))}.s`;
const AN_1 = jwt(an, 1);
const AN_2 = jwt(an, 2);
const BINH = jwt(binh, 1);
// Tokens of an unknown format: only GET /api/auth/me can tell whose they are.
const owners: Record<string, User> = { [AN_1]: an, [AN_2]: an, [BINH]: binh, 'opaque-an': an, 'opaque-binh': binh };

const owner = () => owners[getStoredToken() ?? ''];
const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));

function course() {
  const name = owner()?.displayName ?? 'khách';
  return { id: 'c-1', slug: 'khoa', title: `Khóa của ${name}`, description: '', level: 'Beginner', status: 'Draft', ownerName: name, isEnrolled: true };
}

/** An answer to GET /api/auth/me that the test gives when it wants to. */
let answerMe: ((answer: unknown) => void)[] = [];
const waitForTest = () => new Promise((resolve) => answerMe.push(resolve));

function openApp(path: string, me: () => unknown = owner) {
  let answer = me;
  const calls = fakeApi({
    'GET /api/auth/me': () => answer(),
    'GET /api/courses': () => [course()],
    'GET /api/languages': [],
    'GET /api/manage/courses': () => [course()],
    'GET /api/manage/courses/c-1': () => ({ ...course(), chapters: [{ id: 'ch-1', title: 'Chương 1', orderIndex: 1, lessons: [] }] }),
  });
  window.history.pushState({}, '', path);
  render(<App />);
  return {
    answerMeWith: (next: () => unknown) => (answer = next),
    meCount: () => calls.filter((c) => c.path === '/api/auth/me').length,
  };
}

const storageEvent = (key: string | null) => act(async () => void window.dispatchEvent(new StorageEvent('storage', { key })));

/** What this tab sees when another one logs in (a token) or out (null). */
async function changeInOtherTab(token: string | null) {
  setStoredToken(token);
  await storageEvent(TOKEN_STORAGE_KEY);
}

const DRAFT = 'Đang soạn dở';
/** Writes the title of a new lesson. */
async function writeDraft() {
  expect(await screen.findByRole('heading', { name: 'Khóa của An' })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('link', { name: 'Thêm bài học' }));
  fireEvent.change(await screen.findByLabelText('Tiêu đề bài học'), { target: { value: DRAFT } });
}
const expectDraft = () => {
  expect(screen.getByLabelText('Tiêu đề bài học')).toHaveValue(DRAFT);
  expect(window.location.pathname).toBe('/manage/courses/c-1');
};

// App keeps one query cache for the whole file: an hour later, what the test before loaded is loaded again.
const realNow = Date.now;
let hours = 0;

beforeEach(() => {
  const offset = ++hours * 3_600_000;
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
  answerMe = [];
  setStoredToken(AN_1);
});
afterEach(() => vi.restoreAllMocks());

describe('Another tab logs out', () => {
  it.each([
    ['removing the token', () => changeInOtherTab(null)],
    [
      'clearing the whole storage',
      () => {
        localStorage.clear();
        return storageEvent(null);
      },
    ],
  ])('ends the session here too, after %s', async (_, logOut) => {
    openApp('/manage/courses/c-1');
    await writeDraft();

    await logOut();

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.queryByTitle('Đăng xuất')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Khóa của An' })).not.toBeInTheDocument();
  });

  it.each(['/', '/courses'])('replaces the data of that user on the public page %s', async (path) => {
    openApp(path);
    expect(await screen.findByText('Khóa của An')).toBeInTheDocument();
    await screen.findAllByTitle('Đăng xuất');

    await changeInOtherTab(null);

    expect(await screen.findByText('Khóa của khách')).toBeInTheDocument();
    expect(screen.queryByText('Khóa của An')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
  });

  it('does nothing when something else in the storage changes', async () => {
    const { meCount } = openApp('/manage/courses/c-1');
    await writeDraft();
    await storageEvent('llm_theme');
    expectDraft();
    expect(meCount()).toBe(1);
  });
});

describe('Another tab logs in again as the same user', () => {
  it.each([AN_2, 'opaque-an'])('keeps the page and the draft while and after checking the new token (%s)', async (token) => {
    const { answerMeWith, meCount } = openApp('/manage/courses/c-1');
    await writeDraft();
    answerMeWith(waitForTest);

    await changeInOtherTab(token);
    expect(meCount()).toBe(2);
    expectDraft();

    await act(async () => answerMe[0](an));
    expectDraft();
    expect(getStoredToken()).toBe(token);
  });

  it('keeps them when the new token cannot be checked, and a retry works', async () => {
    const { answerMeWith } = openApp('/manage/courses/c-1');
    await writeDraft();
    answerMeWith(noNetwork);

    await changeInOtherTab(AN_2);
    expect(await screen.findByText(/Chưa kết nối được/)).toBeInTheDocument();
    expectDraft();

    answerMeWith(owner);
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument());
    expectDraft();
  });
});

describe('Another tab logs in as someone else', () => {
  it('closes the page of the first user before the new token is checked', async () => {
    const { answerMeWith } = openApp('/manage/courses/c-1');
    await writeDraft();
    answerMeWith(waitForTest);

    await changeInOtherTab(BINH);
    expect(screen.queryByDisplayValue(DRAFT)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Khóa của An' })).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/manage/courses/c-1');

    await act(async () => answerMe[0](binh));
    expect(await screen.findByRole('heading', { name: 'Khóa của Bình' })).toBeInTheDocument();
    expect(screen.getByText('Bình')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(DRAFT)).not.toBeInTheDocument();
  });

  it('closes it after the check when the token does not say whose it is', async () => {
    openApp('/manage/courses/c-1');
    await writeDraft();

    await changeInOtherTab('opaque-binh');

    expect(await screen.findByRole('heading', { name: 'Khóa của Bình' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Khóa của An' })).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(DRAFT)).not.toBeInTheDocument();
  });

  it('replaces what a guest sees', async () => {
    setStoredToken(null);
    openApp('/courses');
    expect(await screen.findByText('Khóa của khách')).toBeInTheDocument();

    await changeInOtherTab(BINH);

    expect(await screen.findByRole('heading', { name: 'Khóa của Bình' })).toBeInTheDocument();
    expect(screen.getAllByTitle('Đăng xuất')[0]).toBeInTheDocument();
    expect(screen.queryByText('Khóa của khách')).not.toBeInTheDocument();
  });
});

describe('The token changes while it is being checked', () => {
  it.each([
    ['answers', () => an],
    ['is refused', () => problem(401, 'Bạn chưa đăng nhập.')()],
  ])('checks the new one when the old check %s before the event arrives', async (_, oldAnswer) => {
    const { answerMeWith, meCount } = openApp('/manage/courses/c-1', waitForTest);
    setStoredToken(BINH);
    answerMeWith(owner);

    await act(async () => answerMe[0](oldAnswer()));

    expect(await screen.findByRole('heading', { name: 'Khóa của Bình' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/manage/courses/c-1');
    expect(meCount()).toBe(2);
  });

  it('checks the new one at once when the event arrives first, and ignores the old answer', async () => {
    const { answerMeWith, meCount } = openApp('/manage/courses/c-1', waitForTest);
    answerMeWith(owner);
    await changeInOtherTab(BINH);
    expect(await screen.findByRole('heading', { name: 'Khóa của Bình' })).toBeInTheDocument();

    await act(async () => answerMe[0](an));

    expect(screen.getByText('Bình')).toBeInTheDocument();
    expect(getStoredToken()).toBe(BINH);
    expect(meCount()).toBe(2);
  });
});

it('keeps the invite link for the next login when logging out from that notice', async () => {
  openApp('/join#CODE', problem(500, 'Đã có lỗi xảy ra.'));
  await screen.findByText(/Chưa kết nối được/);

  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

  await waitFor(() => expect(window.location.pathname).toBe('/login'));
  expect(window.history.state.usr).toEqual({ from: '/join#CODE' });
});

it('offers logging out when the session cannot be checked', async () => {
  openApp('/manage/courses/c-1', problem(500, 'Đã có lỗi xảy ra.'));
  await screen.findByText(/Chưa kết nối được/);

  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

  await waitFor(() => expect(window.location.pathname).toBe('/login'));
  expect(getStoredToken()).toBeNull();
  expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
});
