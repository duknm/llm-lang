// LỊCH SỬ THAY ĐỔI
// 2026-12-29: trang lớp gọi thêm kết quả các quiz
// 2026-12-29: nhãn Riêng tư ở khu Quản lý nằm trên thẻ khóa học
// 2026-12-29: sửa khóa và mã mời ở tab Cài đặt; bảng khóa học ở /manage/courses; nút Đăng xuất và logo có cả ở đầu trang điện thoại lẫn cột menu trái
// 2026-12-25: tạo file, khóa Riêng tư: form khóa học, mã mời, trang /join, xóa người học, đổi người dùng, API cũ

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, getStoredToken, setStoredToken } from '@/api/client';
import { fakeApi, type FakeRequest } from '@/test/fakeApi';
import type { CourseDetail, CourseVisibility } from '@/types/api';

const person = (id: string, role = 'Learner') => ({ id, email: `${id}@example.test`, displayName: id, role, createdAt: '2026-01-01T00:00:00Z' });
const author = person('u-author', 'Author');
const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: null };
const TITLE = 'Lớp kín HSK';
const course = (extra: Partial<CourseDetail> = {}): CourseDetail => ({
  id: 'c-1', ownerId: 'u-author', ownerName: 'Miz', slug: 'lop-kin', title: TITLE, description: '', level: 'Beginner',
  languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Published', visibility: 'Private', orderIndex: 1,
  chapterCount: 0, lessonCount: 0, completedLessons: 0, progressPercent: 0, isEnrolled: true, sequentialLock: false,
  chapters: [], ...extra,
});
const learner = (displayName: string) => ({
  userId: `id-${displayName}`, displayName, email: `${displayName}@example.test`, enrolledAt: '2026-12-01T00:00:00Z',
  completedLessons: 0, totalLessons: 0, progressPercent: 0, lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0,
});
const problem = (status: number, detail?: string) => () => new Response(JSON.stringify(detail ? { detail } : {}), { status });
const notFound = problem(404, 'Không tìm thấy khóa học.');
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));

type Routes = Record<string, (req: FakeRequest) => unknown>;

/** `routes` can be changed while the app runs. */
function openApp(path: string, extra: Routes = {}, user: ReturnType<typeof person> | null = author) {
  setStoredToken(user && 'jwt');
  const routes: Routes = {
    'GET /api/auth/me': () => user,
    'GET /api/languages': () => [chinese],
    'GET /api/courses': () => [course()],
    'GET /api/courses/lop-kin': () => course(),
    'GET /api/manage/courses': () => [course()],
    'GET /api/manage/stats': () => ({ scope: 'author', publishedCourses: 1, draftCourses: 0, totalLessons: 0, totalLearners: 0 }),
    'GET /api/manage/courses/c-1': () => course(),
    'GET /api/manage/courses/c-1/invite-code': () => ({ code: 'ABCDE23456' }),
    'GET /api/manage/courses/c-1/quizzes': () => ({ learnerCount: 2, quizzes: [], chapters: [] }),
    'GET /api/manage/courses/c-1/weak-words': () => ({ language: chinese, attemptedLearners: 0, total: 0, items: [] }),
    'GET /api/users/me/profile': () => ({ user, enrolledCourses: [course()] }),
    ...extra,
  };
  const calls = fakeApi(
    new Proxy(routes, { get: (target, key: string) => (key in target ? (req: FakeRequest) => target[key](req) : undefined) })
  );
  window.history.pushState({}, '', path);
  render(<App />);
  return { routes, calls, sent: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route) };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** "Riêng tư" is also a choice of the filter. */
const badge = () => screen.queryAllByText('Riêng tư', { ignore: 'option' });
const codeBox = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Mã mời' });

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  // App keeps one query cache for the whole file; signing out empties it. On a page without courses, or the courses of
  // this test would be loaded again at once, and the next test would see them.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('Visibility in the course form', () => {
  /** The course was `before` when the form was opened; the API answers a save with `after`. */
  async function editCourse(before: CourseVisibility | undefined, after: CourseVisibility | undefined, extra: Partial<CourseDetail> = {}) {
    const app = openApp('/manage/courses/c-1/settings', {
      'GET /api/manage/courses': () => [course({ visibility: before, ...extra })],
      'GET /api/manage/courses/c-1': () => course({ visibility: before, ...extra }),
      'PUT /api/manage/courses/c-1': () => course({ visibility: after, ...extra }),
    });
    await screen.findByRole('button', { name: 'Lưu khóa học' });
    return {
      ...app,
      choose: (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name })),
      save: () => fireEvent.click(button('Lưu khóa học')),
      body: () => app.sent('PUT /api/manage/courses/c-1')[0].body as { visibility?: string },
    };
  }

  it('to private: says who stays, sends it, and says it is saved', async () => {
    const { choose, save, body } = await editCourse('Public', 'Private');
    expect(screen.getByRole('radio', { name: /Công khai/ })).toBeChecked();
    expect(screen.queryByText(/Người đã đăng ký vẫn học tiếp/)).not.toBeInTheDocument();

    choose(/Riêng tư/);
    expect(screen.getByText(/Người đã đăng ký vẫn học tiếp/)).toBeInTheDocument();
    save();

    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(body().visibility).toBe('Private');
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('to public: asks first', async () => {
    const { choose, save, body, sent } = await editCourse('Private', 'Public');
    choose(/Công khai/);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    save();
    expect(vi.mocked(window.confirm).mock.lastCall?.[0]).toMatch(/Ai cũng sẽ thấy khóa này/);
    expect(sent('PUT /api/manage/courses/c-1')).toHaveLength(0);
    expect(screen.getByRole('radio', { name: /Công khai/ })).toBeChecked();

    save();
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(body().visibility).toBe('Public');
  });

  it.each([
    ['answers Public', 'Public', 'Published', /chuyển khóa về Nháp ngay/],
    ['leaves it out', undefined, 'Published', /chuyển khóa về Nháp ngay/],
    ['answers Public for a draft', 'Public', 'Draft', /giữ khóa ở Nháp/],
  ] as const)('wanted private but the API %s: an error that says to use a draft', async (_, after, status, advice) => {
    const { choose, save } = await editCourse('Public', after, { status });
    choose(/Riêng tư/);
    save();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('CHƯA thành Riêng tư');
    expect(alert).toHaveTextContent(advice);
    // Saved: nothing is left to take back.
    expect(screen.queryByRole('button', { name: 'Bỏ thay đổi' })).not.toBeInTheDocument();
  });

  it.each(['Private', undefined] as const)('wanted public but the API answers %s: an error that does not talk about drafts', async (after) => {
    const { choose, save } = await editCourse('Private', after);
    choose(/Công khai/);
    save();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('chưa đổi được khóa sang Công khai');
    expect(alert).not.toHaveTextContent(/Nháp/);
  });

  it.each([['Public', 'Private', 'Riêng tư'], ['Private', 'Public', 'Công khai']] as const)(
    'not touched, and changed from %s to %s elsewhere: not sent, and no error',
    async (before, after, label) => {
      const { save, body } = await editCourse(before, after);
      save();

      expect(await screen.findByText(`Đã lưu. Chế độ của khóa vừa được đổi ở nơi khác, hiện là ${label}.`)).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(body()).not.toHaveProperty('visibility');
    }
  );

  it('not touched, and missing in the answer of an older API: nothing to say', async () => {
    const { save } = await editCourse('Private', undefined);
    save();
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
  });

  it('is sent again after an answer got lost, even when put back', async () => {
    const { choose, save, routes, sent } = await editCourse('Private', 'Private');
    routes['PUT /api/manage/courses/c-1'] = noNetwork;
    choose(/Công khai/);
    save();
    expect(await screen.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');

    routes['PUT /api/manage/courses/c-1'] = () => course();
    choose(/Riêng tư/);
    save();
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(sent('PUT /api/manage/courses/c-1')[1].body).toMatchObject({ visibility: 'Private' });
  });

  /** A public course was made private, but the answer got lost. Now public is chosen again. */
  async function putBackToPublic(after: CourseVisibility | undefined) {
    const app = await editCourse('Public', after);
    const answer = app.routes['PUT /api/manage/courses/c-1'];
    app.routes['PUT /api/manage/courses/c-1'] = noNetwork;
    app.choose(/Riêng tư/);
    app.save();
    await screen.findByRole('alert');
    expect(window.confirm).not.toHaveBeenCalled();
    app.routes['PUT /api/manage/courses/c-1'] = answer;
    app.choose(/Công khai/);
    return app;
  }

  it('asks before public also when the course may have become private, without saying that it is', async () => {
    const { save, sent } = await putBackToPublic('Public');
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    save();
    const question = vi.mocked(window.confirm).mock.lastCall?.[0];
    expect(question).toMatch(/Ai cũng sẽ thấy khóa này/);
    expect(question).not.toMatch(/Riêng tư|Chuyển/);
    expect(sent('PUT /api/manage/courses/c-1')).toHaveLength(1);
    expect(screen.getByRole('radio', { name: /Công khai/ })).toBeChecked();

    save();
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(sent('PUT /api/manage/courses/c-1')[1].body).toMatchObject({ visibility: 'Public' });
  });

  it('a public course that stays public with an older API is not an error', async () => {
    const { save } = await putBackToPublic(undefined);
    save();
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is hidden for an older API, together with the badge and the code', async () => {
    await editCourse(undefined, undefined);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    fireEvent.click(button(/Đổi khóa học/));
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả khóa học' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo khóa học' }));
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(badge()).toHaveLength(0);
  });

  /** Fills in a new private course, up to the save button. */
  async function fillInPrivateCourse() {
    fireEvent.click(button('Tạo khóa học'));
    const box = within(screen.getByRole('dialog'));
    expect(box.getByRole('radio', { name: /Công khai/ })).toBeChecked();
    fireEvent.change(box.getAllByRole('textbox')[0], { target: { value: 'Khóa mới' } });
    await box.findByRole('option', { name: 'Tiếng Trung' });
    fireEvent.change(box.getByRole('combobox', { name: 'Ngôn ngữ' }), { target: { value: 'zh' } });
    fireEvent.click(box.getByRole('radio', { name: /Riêng tư/ }));
  }

  it('is sent for a new course even when the choice went away, because the list shows an older API', async () => {
    let finishList = () => {};
    const { sent } = openApp('/manage/courses', {
      'GET /api/manage/courses': () =>
        new Promise((resolve) => (finishList = () => resolve([course({ visibility: undefined })]))),
      'POST /api/manage/courses': () => course({ status: 'Draft', visibility: undefined }),
    });
    await screen.findByRole('button', { name: 'Tạo khóa học' });
    await fillInPrivateCourse();
    await act(async () => finishList());
    await waitFor(() => expect(screen.queryByRole('radio')).not.toBeInTheDocument());
    fireEvent.click(button('Lưu khóa học'));

    expect(await screen.findByRole('alert')).toHaveTextContent(/CHƯA thành Riêng tư.*giữ khóa ở Nháp/);
    expect(sent('POST /api/manage/courses')[0].body).toMatchObject({ visibility: 'Private' });
  });

  it.each([['Private', 'Đã lưu thông tin khóa học.'], [undefined, /CHƯA thành Riêng tư.*giữ khóa ở Nháp/]] as const)(
    'can be chosen for the very first course, and is checked (the API answers %s)',
    async (after, message) => {
      const { sent } = openApp('/manage', {
        'GET /api/manage/courses': () => [],
        'POST /api/manage/courses': () => course({ status: 'Draft', visibility: after }),
      });
      await screen.findByText(/Chưa có khóa học nào/);
      await fillInPrivateCourse();
      fireEvent.click(button('Lưu khóa học'));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(sent('POST /api/manage/courses')[0].body).toMatchObject({ visibility: 'Private' });
    }
  );
});

describe('Invite code on the manage page', () => {
  async function openPanel(extra: Routes = {}, detail: Partial<CourseDetail> = {}) {
    const app = openApp('/manage/courses/c-1/settings', { 'GET /api/manage/courses/c-1': () => course(detail), ...extra });
    await screen.findByRole('heading', { name: TITLE });
    return app;
  }
  const LINK = `${window.location.origin}/join#ABCDE-23456`;

  it('shows the code and the link, and copies them', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText } });
    await openPanel();

    expect(await screen.findByRole('textbox', { name: 'Mã' })).toHaveValue('ABCDE-23456');
    expect(screen.getByRole('textbox', { name: 'Link mời' })).toHaveValue(LINK);
    fireEvent.click(button('Chép mã'));
    fireEvent.click(button('Chép link'));
    await waitFor(() => expect(writeText.mock.calls).toEqual([['ABCDE-23456'], [LINK]]));
    vi.unstubAllGlobals();
  });

  it('can still be selected when the browser blocks copying', async () => {
    vi.stubGlobal('navigator', { ...window.navigator, clipboard: undefined });
    const { routes } = await openPanel();
    const link = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Link mời' });
    fireEvent.click(button('Chép link'));

    expect(await screen.findByText(/Không chép được, hãy chép tay/)).toBeInTheDocument();
    fireEvent.focus(link);
    expect(link).toHaveAttribute('readonly');
    expect(link.value.slice(link.selectionStart!, link.selectionEnd!)).toBe(LINK);

    // Not true for the next code.
    routes['GET /api/manage/courses/c-1/invite-code'] = routes['POST /api/manage/courses/c-1/invite-code'] =
      () => ({ code: 'NNNNN33333' });
    fireEvent.click(button('Đổi mã'));
    await screen.findByText(/Mã cũ không còn dùng được/);
    expect(button('Chép link')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('is changed after a question, and shows the code that is in use', async () => {
    const { routes, sent } = await openPanel();
    await screen.findByRole('textbox', { name: 'Mã' });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(button('Đổi mã'));
    expect(sent('POST /api/manage/courses/c-1/invite-code')).toHaveLength(0);

    // Changed twice at the same time: the other one won.
    routes['POST /api/manage/courses/c-1/invite-code'] = () => ({ code: 'MMMMM22222' });
    routes['GET /api/manage/courses/c-1/invite-code'] = () => ({ code: 'NNNNN33333' });
    fireEvent.click(button('Đổi mã'));

    expect(await screen.findByText(/Mã cũ không còn dùng được/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Mã' })).toHaveValue('NNNNN-33333');
  });

  it('is loaded again when the answer to a change got lost', async () => {
    const { routes } = await openPanel({ 'POST /api/manage/courses/c-1/invite-code': noNetwork });
    await screen.findByRole('textbox', { name: 'Mã' });
    routes['GET /api/manage/courses/c-1/invite-code'] = () => ({ code: 'NNNNN33333' });
    fireEvent.click(button('Đổi mã'));

    expect(await screen.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');
    expect(screen.getByRole('textbox', { name: 'Mã' })).toHaveValue('NNNNN-33333');
  });

  it('says that the code of a draft does not work yet', async () => {
    await openPanel({}, { status: 'Draft' });
    expect(await screen.findByText(/mã chưa dùng được/)).toBeInTheDocument();
  });

  it('is not there for a public course', async () => {
    const { sent } = await openPanel({}, { visibility: 'Public' });
    await screen.findByRole('button', { name: 'Lưu khóa học' });
    expect(screen.queryByRole('heading', { name: 'Mã mời' })).not.toBeInTheDocument();
    expect(sent('GET /api/manage/courses/c-1/invite-code')).toHaveLength(0);
  });
});

describe('Joining with a code', () => {
  const an = person('u-an');
  const join = { 'POST /api/courses/join': () => ({ slug: 'lop-kin' }) };

  it('fills in the code of the link, waits for the button, and opens the course with fresh data', async () => {
    const { calls, routes, sent } = openApp('/courses', { ...join, 'GET /api/courses': () => [] }, an);
    fireEvent.click(await screen.findByRole('link', { name: 'Nhập mã mời' }));
    expect(await codeBox()).toHaveValue('');
    await act(async () => {
      window.location.hash = '#ABCDE-23456';
    });
    await waitFor(async () => expect(await codeBox()).toHaveValue('ABCDE-23456'));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    routes['GET /api/courses'] = () => [course()];
    fireEvent.click(button('Vào khóa học'));

    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();
    expect(window.location.pathname + window.location.hash).toBe('/courses/lop-kin');
    expect(sent('POST /api/courses/join').map((c) => c.body)).toEqual([{ code: 'ABCDE-23456' }]);
    // The list loaded a moment ago is not used again.
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả khóa học' }));
    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();
  });

  it('follows the link when only the part after # changes, and drops the old error', async () => {
    openApp('/join#ABCDE-23456', { 'POST /api/courses/join': problem(404, 'Mã mời không đúng hoặc không còn dùng được.') }, an);
    await codeBox();
    await waitFor(() => expect(button('Vào khóa học')).toBeEnabled());
    fireEvent.click(button('Vào khóa học'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã mời không đúng hoặc không còn dùng được.');

    await act(async () => {
      window.location.hash = '#MMMMM-22222';
    });
    await waitFor(async () => expect(await codeBox()).toHaveValue('MMMMM-22222'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each(['#%E0%A4%A', '#%', '#<img src=x>', '#%00%00', `#${'A'.repeat(101)}`])('leaves the box empty for a damaged link (%s)', async (hash) => {
    openApp(`/join${hash}`, {}, an);
    expect(await codeBox()).toHaveValue('');
  });

  it.each([
    [405, undefined, 'Máy chủ đang cập nhật, vui lòng thử lại sau vài phút.'],
    [429, 'Bạn thao tác quá nhanh.', 'Bạn thao tác quá nhanh.'],
  ])('explains a %s', async (status, detail, message) => {
    openApp('/join#ABCDE-23456', { 'POST /api/courses/join': problem(status, detail) }, an);
    await waitFor(() => expect(button('Vào khóa học')).toBeEnabled());
    fireEvent.click(button('Vào khóa học'));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(await codeBox()).toHaveValue('ABCDE-23456');
  });

  const session = { accessToken: 'jwt', user: an };
  const logIn = () => {
    fireEvent.change(screen.getByPlaceholderText('ban@example.com'), { target: { value: 'an@example.test' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret' } });
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Đăng nhập' }));
  };
  const register = () => {
    fireEvent.change(screen.getByPlaceholderText('Nguyễn Văn A'), { target: { value: 'An' } });
    fireEvent.change(screen.getByPlaceholderText('ban@example.com'), { target: { value: 'an@example.test' } });
    fireEvent.change(screen.getByPlaceholderText('Ít nhất 6 ký tự'), { target: { value: 'secret' } });
    fireEvent.change(screen.getByPlaceholderText('Nhập lại mật khẩu'), { target: { value: 'secret' } });
    fireEvent.click(button('Đăng ký ngay'));
  };
  const main = () => within(screen.getByRole('main'));
  const header = () => within(screen.getByRole('banner'));
  const follow = (link: HTMLElement) => fireEvent.click(link);

  it.each([
    ['login', () => { follow(main().getByRole('link', { name: 'Đăng nhập' })); logIn(); }],
    ['registering', () => { follow(main().getByRole('link', { name: 'Đăng ký' })); register(); }],
    ['login, then registering instead', () => {
      follow(main().getByRole('link', { name: 'Đăng nhập' }));
      follow(main().getByRole('link', { name: 'Đăng ký miễn phí' }));
      register();
    }],
    ['registering, then login instead', () => {
      follow(main().getByRole('link', { name: 'Đăng ký' }));
      follow(main().getByRole('link', { name: 'Đăng nhập' }));
      logIn();
    }],
    ['the links of the header', () => {
      follow(header().getByRole('link', { name: 'Đăng ký' }));
      follow(header().getByRole('link', { name: 'Đăng nhập' }));
      logIn();
    }],
    ['the Enter key', () => {
      fireEvent.submit(screen.getByRole('textbox', { name: 'Mã mời' }).closest('form')!);
      logIn();
    }],
  ])('a guest comes back with the code after %s', async (_, signIn) => {
    const { sent } = openApp('/join#ABCDE-23456', {
      ...join, 'POST /api/auth/login': () => session, 'POST /api/auth/register': () => session,
    }, null);
    await waitFor(() => expect(main().getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument());

    signIn();

    await waitFor(() => expect(button('Vào khóa học')).toBeEnabled());
    expect(await codeBox()).toHaveValue('ABCDE-23456');
    expect(window.location.pathname + window.location.hash).toBe('/join#ABCDE-23456');
    expect(sent('POST /api/courses/join')).toHaveLength(0);
    expect(Object.keys(localStorage).join()).not.toContain('ABCDE');
  });

  it('keeps a code that a guest typed', async () => {
    openApp('/join', { 'POST /api/auth/login': () => session }, null);
    fireEvent.change(await codeBox(), { target: { value: 'abcde 23456' } });
    follow(main().getByRole('link', { name: 'Đăng nhập' }));
    logIn();
    await waitFor(async () => expect(await codeBox()).toHaveValue('abcde 23456'));
  });

  it.each(['/', '/courses'])('can be reached from %s, also when there are no courses', async (path) => {
    openApp(path, { 'GET /api/courses': () => [] }, null);
    await screen.findByText(/Chưa có khóa học nào|Không tìm thấy khóa học/);
    expect(screen.getByRole('link', { name: 'Nhập mã mời' })).toHaveAttribute('href', '/join');
  });
});

describe.each(['/', '/courses', '/courses/lop-kin', '/profile', '/manage/courses', '/manage/courses/c-1'])('The badge on %s', (path) => {
  it('is there for a private course', async () => {
    openApp(path);
    await waitFor(() => expect(badge()).toHaveLength(1));
  });

  it('is not there for a public course', async () => {
    const open = course({ visibility: 'Public' });
    openApp(path, {
      'GET /api/courses': () => [open],
      'GET /api/courses/lop-kin': () => open,
      'GET /api/manage/courses': () => [open],
      'GET /api/manage/courses/c-1': () => open,
      'GET /api/users/me/profile': () => ({ user: author, enrolledCourses: [open] }),
    });
    expect((await screen.findAllByText(TITLE))[0]).toBeInTheDocument();
    expect(badge()).toHaveLength(0);
  });
});

describe('Removing a learner from the class', () => {
  const REMOVE = 'DELETE /api/manage/courses/c-1/learners/id-An';
  const list = (...names: string[]) => () => ({ total: names.length, learners: names.map(learner) });
  const openClass = (extra: Routes = {}) =>
    openApp('/manage/courses/c-1/learners', { 'GET /api/manage/courses/c-1/learners': list('An', 'Bình'), ...extra });
  const removeAn = async () => fireEvent.click(await screen.findByRole('button', { name: 'Xóa An khỏi lớp' }));

  it('asks, says what is kept, and loads the class again', async () => {
    const { routes, sent } = openClass();
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    await removeAn();
    const question = vi.mocked(window.confirm).mock.lastCall?.[0];
    expect(question).toMatch(/Tiến độ, kết quả quiz và thẻ ôn của người này vẫn được giữ/);
    expect(question).toMatch(/còn mã mời thì người đó vào lại được. Muốn chặn, hãy đổi mã mời/);
    expect(sent(REMOVE)).toHaveLength(0);

    routes[REMOVE] = () => {
      routes['GET /api/manage/courses/c-1/learners'] = list('Bình');
      return undefined;
    };
    await removeAn();
    expect(await screen.findByText(/Đã xóa An khỏi lớp/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'An' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Người học (1)' })).toHaveFocus();
  });

  it.each([['already gone', problem(404, 'Không tìm thấy người học.'), 'Không tìm thấy người học.'],
    ['no answer', noNetwork, 'chưa chắc thao tác đã được lưu']])('shows the class as it is now: %s', async (_, answer, message) => {
    const { routes } = openClass({ [REMOVE]: answer });
    await screen.findByRole('button', { name: 'Xóa An khỏi lớp' });
    routes['GET /api/manage/courses/c-1/learners'] = list('Bình');
    await removeAn();

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('link', { name: 'An' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Người học (1)' })).toHaveFocus();
  });

  it('leaves the focus alone when they are still in the class after an error', async () => {
    openClass({ [REMOVE]: noNetwork });
    const remove = await screen.findByRole('button', { name: 'Xóa An khỏi lớp' });
    remove.focus();
    fireEvent.click(remove);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(remove).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Người học (2)' })).not.toHaveFocus();
  });

  it.each(['Public', undefined] as const)('is not offered when the visibility is %s', async (visibility) => {
    openClass({ 'GET /api/manage/courses/c-1': () => course({ visibility }) });
    await screen.findByRole('link', { name: 'An' });
    await screen.findByRole('heading', { name: TITLE });
    expect(screen.queryByRole('button', { name: /khỏi lớp/ })).not.toBeInTheDocument();
  });
});

describe('Another user in the same browser', () => {
  const an = person('u-an');
  const binh = person('u-binh');
  const isAn = () => getStoredToken() === 'jwt-an';

  /** Everything the page shows from now on, also for a moment. */
  function watchPage() {
    let seen = document.body.innerHTML;
    const observer = new MutationObserver(() => (seen += document.body.innerHTML));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      return seen;
    };
  }

  it.each([['a guest', null], ['someone else', binh]] as const)('%s never sees the private course of the one before', async (_, next) => {
    const answers: (() => void)[] = [];
    /** Slow for the second user, so anything left in the cache would stay on screen. */
    const slowly = (answer: () => unknown) => () =>
      isAn() ? answer() : new Promise((resolve) => answers.push(() => resolve(answer())));
    const { routes } = openApp('/courses/lop-kin', {}, an);
    setStoredToken('jwt-an');
    routes['GET /api/auth/me'] = () => (isAn() ? an : binh);
    routes['GET /api/courses'] = slowly(() => (isAn() ? [course()] : []));
    routes['GET /api/courses/lop-kin'] = slowly(() => (isAn() ? course() : notFound()));
    routes['POST /api/auth/login'] = () => ({ accessToken: 'jwt-binh', user: binh });
    // An has seen the course on all three pages.
    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả khóa học' }));
    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('link', { name: 'LLMoon' })[0]);
    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();

    fireEvent.click(screen.getAllByTitle('Đăng xuất')[0]);
    await screen.findByRole('heading', { name: 'Đăng nhập vào LLMoon' });
    const seen = watchPage();
    if (next) {
      fireEvent.change(screen.getByPlaceholderText('ban@example.com'), { target: { value: 'binh@example.test' } });
      fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret' } });
      fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Đăng nhập' }));
      await screen.findAllByTitle('Đăng xuất');
    }
    const finishLoading = () => act(async () => answers.splice(0).forEach((answer) => answer()));

    fireEvent.click(screen.getAllByRole('link', { name: 'LLMoon' })[0]);
    expect(await screen.findByText('Đang tải danh sách khóa học...')).toBeInTheDocument();
    await finishLoading();
    expect(await screen.findByText('Chưa có khóa học nào được xuất bản.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Khám phá khóa học' }));
    expect(await screen.findByText(/Không tìm thấy khóa học đã xuất bản nào/)).toBeInTheDocument();
    await finishLoading();

    act(() => {
      window.history.pushState({}, '', '/courses/lop-kin');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText('Đang tải thông tin khóa học...')).toBeInTheDocument();
    await finishLoading();
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy khóa học' })).toBeInTheDocument();
    expect(seen()).not.toContain(TITLE);
  });

  it('a page that stays open changes at once when the session ends', async () => {
    const { routes } = openApp('/courses', {}, an);
    expect(await screen.findByRole('heading', { name: TITLE })).toBeInTheDocument();
    routes['GET /api/courses'] = () => new Promise(() => {});

    act(() => {
      setStoredToken(null);
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    });

    expect(screen.queryByRole('heading', { name: TITLE })).not.toBeInTheDocument();
    expect(screen.getByText('Đang tải danh sách khóa học...')).toBeInTheDocument();
  });
});
