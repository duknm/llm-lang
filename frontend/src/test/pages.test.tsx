// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu hỏi khi xóa khóa nói thêm về bài về nhà; nộp quiz lỗi mạng thì mời nộp lại
// 2026-12-29: nút đổi vai trò có tên người
// 2026-12-29: thêm ca link về khóa học ở trang hồ sơ, phần giới thiệu khóa cuộn được bằng bàn phím
// 2026-12-29: nhận ra trang khóa học qua số chương và tên bài, vì tên chương nay có ở cả hai khung
// 2026-12-29: theo các đường dẫn mới của khu Quản lý (tab Nội dung, tab Cài đặt, bảng khóa học)
// 2026-12-29: lỗi slug mất khi tên khóa điền lại slug
// 2026-12-29: gõ slug tự do, làm sạch khi rời ô và khi lưu
// 2026-12-28: nộp quiz ở trang làm quiz riêng
// 2026-12-24: câu nhắc thẻ ôn có điều kiện, và chỉ khi có bài học
// 2026-12-24: test câu hỏi trước khi xóa có nói mất thẻ ôn
// 2026-12-24: tạo file, tải lại nền bị lỗi, thao tác ghi khi offline hoặc mất phản hồi, khóa cửa sổ ở trang Quản lý

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { fakeApi, type FakeRequest } from '@/test/fakeApi';

const admin = { id: 'u-1', email: 'admin@example.test', displayName: 'Moi', role: 'Admin', createdAt: '2026-01-01T00:00:00Z' };
const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: null };
const lesson = (id: string, title: string) => ({ id, chapterId: 'ch-1', title, orderIndex: 1, isCompleted: false, isLocked: false });
const course = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Moi', slug: 'khoa', title: 'Khóa HSK', description: '', level: 'Beginner',
  languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Draft', orderIndex: 1, chapterCount: 1, lessonCount: 1,
  completedLessons: 0, progressPercent: 0, isEnrolled: true, sequentialLock: false,
};
const detail = (lessons = [lesson('l-1', 'Bài 1')], chapters: unknown[] = []) => ({
  ...course,
  chapters: [{ id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1, lessons }, ...chapters],
});
const quiz = {
  passPercent: 80,
  language: null,
  questions: [{ id: 'q-1', type: 'TypedAnswer', prompt: 'Xin chào là gì?', audioText: null, options: [] }],
};
const lessonDetail = {
  id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa HSK', chapterTitle: 'Chương 1',
  title: 'Bài 1', contentMarkdown: 'Nội dung bài', orderIndex: 1, language: null, words: [], isCompleted: false,
  quiz: { questionCount: 1, passPercent: 80, bestScorePercent: null },
};

const problem = (status: number, message: string) => () => new Response(JSON.stringify({ detail: message }), { status });
// Not a 5xx or a network error: those are tried once more after a second.
const failure = problem(429, 'Quá nhiều yêu cầu.');
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
const STALE = /đang hiện dữ liệu tải lần trước/;
const UNSURE = 'chưa chắc thao tác đã được lưu';

type Answers = Record<string, () => unknown>;

/** `answers` can be changed while the app runs. */
function openApp(path: string, answers: Answers = {}) {
  const routes: Answers = {
    'GET /api/auth/me': () => admin,
    'GET /api/languages': () => [chinese],
    'GET /api/courses': () => [course],
    'GET /api/courses/khoa': () => detail(),
    'GET /api/lessons/l-1': () => lessonDetail,
    'GET /api/lessons/l-1/quiz': () => quiz,
    'GET /api/manage/courses': () => [course],
    'GET /api/manage/courses/c-1': () => detail(),
    'GET /api/manage/stats': () => ({ scope: 'all', publishedCourses: 7, draftCourses: 0, totalLessons: 1, totalUsers: 42, totalLearners: 1, totalAuthors: 1 }),
    'GET /api/admin/users': () => [admin],
    'GET /api/users/me/profile': () => ({ user: admin, enrolledCourses: [course] }),
    'GET /api/word-lists': () => [
      { id: 'w-1', name: 'HSK cấp 1', languageName: 'Tiếng Trung', description: '', wordCount: 3, startedCount: 0, dueCount: 0 },
    ],
    ...answers,
  };
  const calls: FakeRequest[] = fakeApi(
    new Proxy(routes, { get: (target, key: string) => (key in target ? () => target[key]() : undefined) })
  );
  window.history.pushState({}, '', path);
  render(<App />);
  const count = (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route).length;
  return { routes, calls, count };
}

// App keeps one query cache for the whole file: an hour later, what the test before loaded is loaded again.
const realNow = Date.now;
let offset = 0;
const passAnHour = () => (offset += 3_600_000);

/** Leaving the browser tab and coming back later loads the data on screen again. */
async function comeBackLater() {
  passAnHour();
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

beforeEach(() => {
  passAnHour();
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
  setStoredToken('jwt');
});
afterEach(() => {
  // First, or the page would load its data again because of the next two lines.
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
});

const COURSE = '/manage/courses/c-1';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = (name: string) => within(screen.getByRole('dialog', { name }));
/** Opens the "..." of the chapter or lesson on screen. */
const openMenu = async () => fireEvent.click(await screen.findByRole('button', { name: /^Thao tác khác với/ }));

describe('A failed reload in the background', () => {
  const pages: { name: string; path: string; route: string; text: string }[] = [
    { name: 'home page', path: '/', route: 'GET /api/courses', text: 'Khóa HSK' },
    { name: 'course list', path: '/courses', route: 'GET /api/courses', text: 'Khóa HSK' },
    { name: 'course', path: '/courses/khoa', route: 'GET /api/courses/khoa', text: '1 chương · 1 bài học' },
    { name: 'profile', path: '/profile', route: 'GET /api/users/me/profile', text: 'Khóa HSK' },
    { name: 'word lists', path: '/review', route: 'GET /api/word-lists', text: 'HSK cấp 1' },
    { name: 'managed courses', path: '/manage/courses', route: 'GET /api/manage/courses', text: 'Khóa HSK' },
    { name: 'managed course', path: COURSE, route: 'GET /api/manage/courses/c-1', text: '1 bài học' },
    { name: 'statistics', path: '/manage/courses', route: 'GET /api/manage/stats', text: '42' },
    { name: 'accounts', path: '/admin/users', route: 'GET /api/admin/users', text: 'admin@example.test' },
  ];

  it.each(pages)('keeps the $name and offers to load it again', async ({ path, route, text }) => {
    const { routes, count } = openApp(path);
    expect(await screen.findByText(text)).toBeInTheDocument();

    const works = routes[route];
    routes[route] = failure;
    await comeBackLater();
    expect(await screen.findByText(STALE)).toHaveTextContent('Quá nhiều yêu cầu.');
    expect(screen.getByText(text)).toBeInTheDocument();

    routes[route] = works;
    const before = count(route);
    fireEvent.click(button('Tải lại'));
    await waitFor(() => expect(screen.queryByText(STALE)).not.toBeInTheDocument());
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(count(route)).toBe(before + 1);
  });

  it.each(pages.flatMap((page) => [403, 404].map((status) => ({ ...page, status }))))(
    'removes the $name after a $status',
    async ({ path, route, text, status }) => {
      const { routes } = openApp(path);
        expect(await screen.findByText(text)).toBeInTheDocument();

      routes[route] = problem(status, 'Không xem được nữa.');
      await comeBackLater();

      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.queryByText(text)).not.toBeInTheDocument();
      expect(screen.queryByText(STALE)).not.toBeInTheDocument();
    }
  );
});

it('gives the way back from a profile that cannot be loaded one stop for the keyboard', async () => {
  openApp('/profile', { 'GET /api/users/me/profile': problem(403, 'Không xem được.') });
  const link = await screen.findByRole('link', { name: 'Về khóa học' });
  expect(link).toHaveAttribute('href', '/courses');
  expect(within(link).queryByRole('button')).not.toBeInTheDocument();
});

it('lets the keyboard scroll a long description of a course', async () => {
  openApp('/courses/khoa', { 'GET /api/courses/khoa': () => ({ ...detail(), description: 'Dài lắm' }) });
  const about = await screen.findByRole('region', { name: 'Giới thiệu khóa học' });
  expect(about).toHaveTextContent('Dài lắm');
  expect(about).toHaveAttribute('tabindex', '0');
});

describe('The first load', () => {
  // Addresses no other test uses, so that nothing is cached for them.
  it.each([
    ['course', '/courses/lan-dau', 'GET /api/courses/lan-dau', 'Không mở được khóa học', 'Bài 1'],
    ['lesson', '/lessons/lan-dau', 'GET /api/lessons/lan-dau', 'Không thể mở bài học', 'Nội dung bài'],
  ])('can be repeated when a %s fails', async (_, path, route, title, text) => {
    const { routes } = openApp(path, { [route]: failure });
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.queryByText('Không tìm thấy khóa học')).not.toBeInTheDocument();

    routes[route] = () => (path.startsWith('/lessons') ? lessonDetail : detail());
    fireEvent.click(button('Tải lại'));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('says that a course does not exist only on 404, without a reload button', async () => {
    openApp('/courses/khong-co', { 'GET /api/courses/khong-co': problem(404, 'Không có khóa này.') });
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy khóa học' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại' })).not.toBeInTheDocument();
  });

  it('waits while offline instead of saying that a course does not exist', async () => {
    onlineManager.setOnline(false);
    openApp('/courses/ngoai-tuyen', { 'GET /api/courses/ngoai-tuyen': () => detail() });
    expect(await screen.findByText('Đang tải thông tin khóa học...')).toBeInTheDocument();
    act(() => onlineManager.setOnline(true));
    expect(await screen.findByText('Bài 1')).toBeInTheDocument();
  });
});

describe('Offline', () => {
  it('handing in a quiz fails at once and keeps the answers', async () => {
    const { count } = openApp('/lessons/l-1/quiz', { 'POST /api/lessons/l-1/quiz/attempts': noNetwork });
    const answer = await screen.findByRole('textbox');
    fireEvent.change(answer, { target: { value: '你好' } });
    onlineManager.setOnline(false);

    const submit = () => {
      fireEvent.click(button('Đã làm 1/1'));
      return within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' });
    };
    fireEvent.click(submit());

    expect(await screen.findByText('Không nhận được phản hồi từ máy chủ. Hãy thử nộp lại.')).toBeInTheDocument();
    expect(answer).toHaveValue('你好');
    expect(answer).toBeEnabled();
    expect(submit()).toBeEnabled();
    expect(count('POST /api/lessons/l-1/quiz/attempts')).toBe(1);
  });

  it('saving a lesson fails at once and keeps the draft', async () => {
    const { routes } = openApp(`${COURSE}?lesson=l-1`, { 'PUT /api/manage/lessons/l-1': noNetwork });
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa bài giảng' }));
    const title = await screen.findByLabelText('Tiêu đề bài học');
    fireEvent.change(title, { target: { value: 'Bài 1 sửa' } });
    onlineManager.setOnline(false);

    fireEvent.click(button('Lưu bài học'));

    expect(await screen.findByRole('alert')).toHaveTextContent(UNSURE);
    expect(title).toHaveValue('Bài 1 sửa');
    expect(title).toBeEnabled();
    // Saving the same lesson twice changes nothing more, so this can be pressed again at once.
    expect(button('Lưu bài học')).toBeEnabled();

    onlineManager.setOnline(true);
    routes['PUT /api/manage/lessons/l-1'] = () => ({});
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
  });
});

describe('Forms of the management area', () => {
  const editCourse = async () => {
    openApp(`${COURSE}/settings`);
    return within(await screen.findByRole('region', { name: 'Thông tin khóa học' }));
  };
  const editChapter = async () => {
    openApp(COURSE);
    await openMenu();
    fireEvent.click(button('Sửa chương'));
    return dialog('Chỉnh sửa chương');
  };
  const addLesson = async () => {
    openApp(COURSE);
    fireEvent.click(await screen.findByRole('link', { name: 'Thêm bài học' }));
    return within(await screen.findByRole('form', { name: 'Thêm bài học' }));
  };

  it.each([
    ['course', editCourse, 'Lưu khóa học', 'PUT /api/manage/courses/c-1'],
    ['chapter', editChapter, 'Lưu chương', 'PUT /api/manage/chapters/ch-1'],
    ['lesson', addLesson, 'Lưu bài học', 'POST /api/manage/lessons'],
  ])('the one of a %s stays open and locked while saving, and keeps the draft after an error', async (_, open, save, route) => {
    const form = await open();
    let answer = (_: unknown) => {};
    fakeApi({ [route]: () => new Promise((resolve) => (answer = resolve)) });
    const title = form.getAllByRole('textbox')[0];
    fireEvent.change(title, { target: { value: 'Tên mới' } });

    fireEvent.click(button(save));
    expect(await form.findByRole('button', { name: 'Đang lưu...' })).toBeDisabled();
    expect(title).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(title).toBeInTheDocument();

    await act(async () => answer(problem(400, 'Tên không hợp lệ.')()));
    expect(await form.findByRole('alert')).toHaveTextContent('Tên không hợp lệ.');
    expect(title).toBeEnabled();
    expect(title).toHaveValue('Tên mới');
    expect(button(save)).toBeEnabled();
  });

  it('offers to load the languages again', async () => {
    const { routes } = openApp('/manage/courses', { 'GET /api/languages': failure });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo khóa học' }));
    const box = dialog('Tạo khóa học mới');
    const reload = await box.findByRole('button', { name: 'Tải lại' });

    routes['GET /api/languages'] = () => [chinese];
    fireEvent.click(reload);

    expect(await box.findByRole('option', { name: 'Tiếng Trung' })).toBeInTheDocument();
    await waitFor(() => expect(box.queryByRole('alert')).not.toBeInTheDocument());
  });
});

describe('The slug of a course', () => {
  async function openForm(slug: string) {
    // A title of its own: the course of the test before is still shown at first.
    const edited = { ...course, slug, title: `Khóa ${slug}` };
    const { calls } = openApp(`${COURSE}/settings`, {
      'GET /api/manage/courses/c-1': () => ({ ...edited, chapters: [] }),
      'PUT /api/manage/courses/c-1': () => edited,
    });
    await screen.findByRole('heading', { name: edited.title });
    const field = screen.getByLabelText<HTMLInputElement>('Đường dẫn (Slug)');
    const slugs = () => calls.filter((c) => c.method === 'PUT').map((c) => (c.body as { slug: string }).slug);
    return { field, slugs };
  }
  const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

  it('can be typed with a dash, and is cleaned when the field is left', async () => {
    const { field } = await openForm('khoa');
    type(field, 'hsk-');
    expect(field).toHaveValue('hsk-');
    type(field, 'HSK cấp 1-');
    fireEvent.blur(field);
    expect(field).toHaveValue('hsk-cap-1');
  });

  it('is cleaned when saving with Enter, while the field still has the focus', async () => {
    const { field, slugs } = await openForm('khoa');
    type(field, '-Khóa Mới-');
    fireEvent.submit(field.form!);
    await waitFor(() => expect(slugs()).toEqual(['khoa-moi']));
  });

  it('stays as it was when it is not changed, also with capital letters', async () => {
    const { field, slugs } = await openForm('HSK-1');
    fireEvent.blur(field);
    expect(field).toHaveValue('HSK-1');
    type(field, 'HSK-2');
    type(field, 'HSK-1');
    fireEvent.submit(field.form!);
    await waitFor(() => expect(slugs()).toEqual(['HSK-1']));
  });

  it.each(['--', '中文', '  '])('is not sent when nothing is left of it: "%s"', async (typed) => {
    const { field, slugs } = await openForm('khoa');
    type(field, typed);
    fireEvent.submit(field.form!);
    expect(await screen.findByText('Đường dẫn cần có ít nhất một chữ cái không dấu hoặc chữ số.')).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription(/ít nhất một chữ cái/);
    expect(slugs()).toEqual([]);
    type(field, 'moi');
    expect(field).not.toHaveAccessibleDescription();
  });

  it('has no error left once the title fills it in again', async () => {
    openApp('/manage/courses', { 'GET /api/manage/courses': () => [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo khóa học' }));
    const field = screen.getByLabelText('Đường dẫn (Slug)');
    type(field, '--');
    fireEvent.blur(field);
    expect(field).toHaveAccessibleDescription(/ít nhất một chữ cái/);
    type(screen.getByPlaceholderText(/Tiếng Trung cho người mới/), '中文');
    expect(field).toHaveAccessibleDescription(/ít nhất một chữ cái/);
    type(screen.getByPlaceholderText(/Tiếng Trung cho người mới/), 'Tiếng Trung');
    expect(field).toHaveValue('tieng-trung');
    expect(field).not.toHaveAccessibleDescription();
  });
});

describe('A change on the manage page that got no answer', () => {
  /** Carried out by the server, but the answer is lost. The next reload waits for `finish`. */
  function loseAnswer(routes: Answers, write: string, read: string, dataAfter: unknown) {
    let finish = (_: unknown) => {};
    routes[write] = () => {
      routes[read] = () => new Promise((resolve) => (finish = resolve));
      return noNetwork();
    };
    return { finish: (answer = dataAfter) => act(async () => finish(answer)) };
  }

  it('publishing: shows the real state before the button can be pressed again', async () => {
    const { routes, count } = openApp(`${COURSE}/settings`);
    await screen.findByRole('button', { name: 'Xuất bản ngay' });
    const { finish } = loseAnswer(routes, 'POST /api/manage/courses/c-1/publish', 'GET /api/manage/courses/c-1', { ...detail(), status: 'Published' });

    fireEvent.click(button('Xuất bản ngay'));

    expect(await screen.findByRole('alert')).toHaveTextContent(UNSURE);
    expect(button('Xuất bản ngay')).toBeDisabled();
    expect(button('Xóa khóa học')).toBeDisabled();
    await finish();
    expect(await screen.findByRole('button', { name: 'Chuyển về Nháp' })).toBeEnabled();
    expect(count('POST /api/manage/courses/c-1/publish')).toBe(1);
  });

  it('publishing: stays locked while the reload fails too, until one works', async () => {
    const { routes } = openApp(`${COURSE}/settings`);
    await screen.findByRole('button', { name: 'Xuất bản ngay' });
    const { finish } = loseAnswer(routes, 'POST /api/manage/courses/c-1/publish', 'GET /api/manage/courses/c-1', null);
    fireEvent.click(button('Xuất bản ngay'));
    await screen.findByRole('alert');

    await finish(failure());
    expect(await screen.findByText(STALE)).toBeInTheDocument();
    expect(button('Xuất bản ngay')).toBeDisabled();
    // Another tab and back does not unlock it.
    fireEvent.click(screen.getByRole('link', { name: 'Nội dung' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Cài đặt' }));
    expect(await screen.findByRole('button', { name: 'Xuất bản ngay' })).toBeDisabled();

    routes['GET /api/manage/courses/c-1'] = () => detail();
    fireEvent.click(button('Tải lại'));
    await waitFor(() => expect(button('Xuất bản ngay')).toBeEnabled());
  });

  it.each([
    ['Xóa khóa học', '/settings'],
    ['Xóa chương', ''],
    ['Xóa bài học', '?lesson=l-1'],
  ])('%s: says that review cards may be lost, and does nothing when refused', async (name, where) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { calls } = openApp(COURSE + where);
    if (where !== '/settings') await openMenu();

    fireEvent.click(await screen.findByRole('button', { name }));

    expect(confirm.mock.calls[0][0]).toContain('Nếu người học đã thêm từ trong đó vào Ôn tập, thẻ ôn cũng mất, không lấy lại được.');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('deleting: says nothing about review cards when there is no lesson', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    openApp(COURSE, { 'GET /api/manage/courses/c-1': () => ({ ...detail([]), lessonCount: 0 }) });
    await screen.findByText('Chưa có bài học nào trong chương này.');
    await openMenu();
    fireEvent.click(button('Xóa chương'));
    fireEvent.click(screen.getByRole('link', { name: 'Cài đặt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa khóa học' }));

    expect(confirm.mock.calls).toEqual([['Xóa "Chương 1"?'], ['Xóa khóa học "Khóa HSK"? Bài về nhà đã giao và bài học viên đã nộp cũng mất.']]);
  });

  it('deleting: a course that is gone disappears', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { routes } = openApp(`${COURSE}/settings`);
    await screen.findByRole('button', { name: 'Xóa khóa học' });
    const { finish } = loseAnswer(routes, 'DELETE /api/manage/courses/c-1', 'GET /api/manage/courses/c-1', null);
    routes['GET /api/manage/courses'] = () => [];

    fireEvent.click(button('Xóa khóa học'));
    await screen.findByText(new RegExp(UNSURE));
    await finish(problem(404, 'Không tìm thấy khóa học.')());

    expect(await screen.findByRole('heading', { name: 'Không mở được khóa học' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xóa khóa học' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả khóa học' }));
    expect(await screen.findByText(/Chưa có khóa học nào/)).toBeInTheDocument();
  });

  it.each([
    ['Xóa chương', '', 'DELETE /api/manage/chapters/ch-1'],
    ['Xóa bài học', '?lesson=l-1', 'DELETE /api/manage/lessons/l-1'],
  ])('%s: waits for the reload', async (name, where, write) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { routes } = openApp(COURSE + where);
    await openMenu();
    const { finish } = loseAnswer(routes, write, 'GET /api/manage/courses/c-1', detail());

    fireEvent.click(button(name));
    expect(await screen.findByRole('alert')).toHaveTextContent(UNSURE);
    await openMenu();
    expect(button(name)).toBeDisabled();
    await finish();
    await waitFor(() => expect(button(name)).toBeEnabled());
  });

  it('adding a chapter: the dialog lists the chapters there are before it can be saved again', async () => {
    const { routes, count } = openApp(COURSE);
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm chương' }));
    const added = { id: 'ch-2', courseId: 'c-1', title: 'Chương 2', orderIndex: 2, lessons: [] };
    const { finish } = loseAnswer(routes, 'POST /api/manage/chapters', 'GET /api/manage/courses/c-1', detail(undefined, [added]));
    const box = dialog('Thêm chương');
    const title = box.getByLabelText('Tên chương');
    fireEvent.change(title, { target: { value: 'Chương 2' } });

    fireEvent.click(button('Lưu chương'));

    expect(await box.findByRole('alert')).toHaveTextContent(UNSURE);
    expect(box.getByText(/Đang tải lại nội dung khóa học/)).toBeInTheDocument();
    expect(button('Lưu chương')).toBeDisabled();
    fireEvent.submit(title.closest('form')!);
    await finish();
    expect(await box.findByText(/Khóa học đang có: Chương 1, Chương 2\./)).toBeInTheDocument();
    expect(button('Lưu chương')).toBeEnabled();
    expect(count('POST /api/manage/chapters')).toBe(1);
  });

  it('creating a lesson: the form lists the lessons there are before it can be saved again', async () => {
    const { routes, count } = openApp(`${COURSE}?chapter=ch-1&new=1`);
    const { finish } = loseAnswer(routes, 'POST /api/manage/lessons', 'GET /api/manage/courses/c-1', detail([lesson('l-1', 'Bài 1'), lesson('l-2', 'Bài 2')]));
    fireEvent.change(await screen.findByLabelText('Tiêu đề bài học'), { target: { value: 'Bài 2' } });

    fireEvent.click(button('Lưu bài học'));

    const box = within(screen.getByRole('form', { name: 'Thêm bài học' }));
    expect(await box.findByRole('alert')).toHaveTextContent(UNSURE);
    expect(box.getByText(/Đang tải lại nội dung khóa học/)).toBeInTheDocument();
    expect(button('Lưu bài học')).toBeDisabled();
    await finish();
    expect(await box.findByText(/Chương này đang có: Bài 1, Bài 2\./)).toBeInTheDocument();
    expect(button('Lưu bài học')).toBeEnabled();
    expect(screen.getByLabelText('Tiêu đề bài học')).toHaveValue('Bài 2');
    expect(count('POST /api/manage/lessons')).toBe(1);
  });
});

it('shows a failed role change as an error', async () => {
  const learner = { ...admin, id: 'u-2', email: 'hoc@example.test', role: 'Learner' };
  openApp('/admin/users', {
    'GET /api/admin/users': () => [admin, learner],
    'PUT /api/admin/users/u-2/role': problem(409, 'Tài khoản vừa được sửa ở nơi khác.'),
  });
  fireEvent.click(await screen.findByRole('button', { name: /^Nâng lên Author/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Tài khoản vừa được sửa ở nơi khác.');
});
