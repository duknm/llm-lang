// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu hỏi khi xóa khóa nói thêm về bài về nhà
// 2026-12-29: hai lần bấm liền nhau chỉ gửi một lần; bấm lại menu khi đang lọc
// 2026-12-29: menu có thêm Kết quả bài tập
// 2026-12-29: tạo file, danh sách khóa ở khu Quản lý: thẻ, thao tác trên thẻ, bộ lọc, chỗ mở của menu

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { fakeApi, type FakeRequest } from '@/test/fakeApi';
import type { CourseDetail } from '@/types/api';

const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: null };
const course = (id: string, title: string, extra: Partial<CourseDetail> = {}): CourseDetail => ({
  id, ownerId: 'u-an', ownerName: 'An', slug: `khoa-${id}`, title, description: 'Mô tả', level: 'Beginner', languageCode: 'zh',
  languageName: 'Tiếng Trung', track: 'HSK', status: 'Draft', visibility: 'Public', orderIndex: 3, chapterCount: 2, lessonCount: 5,
  completedLessons: 0, progressPercent: 0, isEnrolled: false, sequentialLock: true, chapters: [], ...extra,
});
const german = course('c-1', 'Tiếng Đức', { status: 'Published', visibility: 'Private' });
const english = course('c-2', 'Tiếng Anh', { status: 'Published', ownerName: 'Đỗ Bình' });
const chineseCourse = course('c-3', 'Giao tiếp');

const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
type Routes = Record<string, (req: FakeRequest) => unknown>;
const LIST = 'GET /api/manage/courses';

/** `server` is what the API has; a test may change it while the app runs. */
function openApp(path = '/manage/courses', { role = 'Author', courses = [german, english, chineseCourse], extra = {} as Routes } = {}) {
  setStoredToken('jwt');
  const server = { courses };
  const find = (id: string) => server.courses.find((c) => c.id === id)!;
  const routes: Routes = {
    'GET /api/auth/me': () => ({ id: 'u-an', email: 'an@example.test', displayName: 'An', role, createdAt: '2026-01-01T00:00:00Z' }),
    'GET /api/languages': () => [chinese],
    'GET /api/courses': () => [],
    'GET /api/manage/stats': () => ({ scope: 'author', publishedCourses: 2, draftCourses: 1, totalLessons: 15, totalLearners: 0 }),
    [LIST]: () => server.courses,
  };
  for (const { id } of courses) {
    const url = `/api/manage/courses/${id}`;
    const change = (changes: Partial<CourseDetail>) => {
      server.courses = server.courses.map((c) => (c.id === id ? { ...c, ...changes } : c));
      return find(id);
    };
    routes[`GET ${url}`] = () => find(id);
    routes[`PUT ${url}`] = (req) => change(req.body as Partial<CourseDetail>);
    routes[`DELETE ${url}`] = () => void (server.courses = server.courses.filter((c) => c.id !== id));
    routes[`POST ${url}/publish`] = () => change({ status: find(id).status === 'Published' ? 'Draft' : 'Published' });
    routes[`GET ${url}/invite-code`] = () => ({ code: 'ABCDE23456' });
  }
  Object.assign(routes, extra);
  const calls = fakeApi(new Proxy(routes, { get: (target, key: string) => (key in target ? (req: FakeRequest) => target[key](req) : undefined) }));
  window.history.pushState({}, '', path);
  render(<App />);
  return { server, routes, calls, sent: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route) };
}

const confirm = vi.fn<(question?: string) => boolean>();
const where = () => window.location.pathname + window.location.search;
const heading = () => screen.getByRole('heading', { level: 1, name: 'Quản lý khóa học' });
const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const loaded = () => screen.findByRole('link', { name: 'Soạn bài: Tiếng Đức' });
const card = (title: string) => within(screen.getByRole('heading', { level: 2, name: title }).closest('li')!);
const more = (title: string) => screen.getByRole('button', { name: `Thao tác khác với khóa ${title}` });
const choose = (title: string, item: string) => {
  fireEvent.click(more(title));
  fireEvent.click(within(screen.getByRole('group')).getByText(item));
};
const search = () => screen.getByRole('searchbox', { name: 'Tìm khóa học' });
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });
const pick = (name: 'Trạng thái' | 'Chế độ', value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));

beforeEach(() => {
  confirm.mockReset().mockReturnValue(true);
  vi.spyOn(window, 'confirm').mockImplementation(confirm);
});
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('A card', () => {
  it('says what the course is, and leads to its parts; every name has the course in it', async () => {
    openApp();
    await loaded();
    expect(titles()).toEqual(['Tiếng Đức', 'Tiếng Anh', 'Giao tiếp']);
    const german = card('Tiếng Đức');
    expect(german.getByText('Đã xuất bản')).toBeInTheDocument();
    expect(german.getByText('Riêng tư')).toBeInTheDocument();
    expect(german.getByText('2 chương · 5 bài')).toBeInTheDocument();
    expect(german.getAllByRole('link').map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['Tiếng Đức', '/manage/courses/c-1'],
      ['Soạn bài: Tiếng Đức', '/manage/courses/c-1'],
      ['Học viên: Tiếng Đức', '/manage/courses/c-1/learners'],
    ]);
    expect(german.getByRole('button', { name: 'Chuyển về Nháp: Tiếng Đức' })).toBeInTheDocument();
    expect(card('Giao tiếp').getByRole('button', { name: 'Xuất bản ngay: Giao tiếp' })).toBeInTheDocument();
    expect(card('Giao tiếp').queryByText('Riêng tư')).not.toBeInTheDocument();
    expect(document.querySelectorAll('a a, a button, button a')).toHaveLength(0);
  });

  it('has the author only for Admin', async () => {
    openApp('/manage/courses', { role: 'Admin' });
    await loaded();
    expect(card('Tiếng Anh').getByText('2 chương · 5 bài · Tác giả: Đỗ Bình')).toBeInTheDocument();
  });

  it.each([
    ['Tiếng Đức', ['Chuyển về Nháp', 'Sửa thông tin khóa', 'Chuyển sang Công khai', 'Mã mời', 'Kết quả bài tập', 'Xem như người học', 'Tất cả cài đặt', 'Xóa khóa học']],
    ['Giao tiếp', ['Xuất bản ngay', 'Sửa thông tin khóa', 'Chuyển sang Riêng tư', 'Kết quả bài tập', 'Xem như người học', 'Tất cả cài đặt', 'Xóa khóa học']],
    ['Khóa cũ', ['Xuất bản ngay', 'Sửa thông tin khóa', 'Kết quả bài tập', 'Xem như người học', 'Tất cả cài đặt', 'Xóa khóa học']],
  ])('%s: has the right things in its menu, in order', async (title, items) => {
    openApp('/manage/courses', { courses: [german, chineseCourse, course('c-4', 'Khóa cũ', { visibility: undefined })] });
    await loaded();
    fireEvent.click(more(title));
    const list = screen.getByRole('group', { name: `Thao tác khác với khóa ${title}` });
    expect([...list.querySelectorAll('a, button')].map((item) => item.textContent?.trim())).toEqual(items);
  });
});

describe('Changing a course from its card', () => {
  it.each(['the button', 'the menu'])('publishes it and makes it a draft again, with %s', async (way) => {
    const { sent } = openApp();
    await loaded();
    const press = (name: string) =>
      way === 'the menu' ? choose('Giao tiếp', name) : fireEvent.click(screen.getByRole('button', { name: `${name}: Giao tiếp` }));
    press('Xuất bản ngay');
    expect(await screen.findByText('Đã xuất bản khóa "Giao tiếp" cho người học!')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Chuyển về Nháp: Giao tiếp' })).toBeEnabled());
    press('Chuyển về Nháp');
    expect(await screen.findByText('Đã chuyển khóa "Giao tiếp" về trạng thái Nháp.')).toBeInTheDocument();
    expect(sent('POST /api/manage/courses/c-3/publish')).toHaveLength(2);
    expect(sent('POST /api/manage/courses/c-1/publish')).toHaveLength(0);
  });

  it('is locked while it is sent, also after the card was filtered away and came back', async () => {
    let answer = (_: unknown) => {};
    const { sent } = openApp('/manage/courses', {
      extra: { 'POST /api/manage/courses/c-3/publish': () => new Promise((resolve) => (answer = resolve)) },
    });
    await loaded();
    const publish = () => screen.getByRole('button', { name: 'Xuất bản ngay: Giao tiếp' });
    fireEvent.click(publish());
    await waitFor(() => expect(publish()).toBeDisabled());
    // Only this course.
    expect(screen.getByRole('button', { name: 'Chuyển về Nháp: Tiếng Đức' })).toBeEnabled();
    type('duc');
    expect(titles()).toEqual(['Tiếng Đức']);
    type('');
    expect(publish()).toBeDisabled();
    fireEvent.click(more('Giao tiếp'));
    for (const name of ['Xuất bản ngay', 'Chuyển sang Riêng tư', 'Xóa khóa học']) expect(screen.getByRole('button', { name })).toBeDisabled();
    await act(async () => answer({ ...chineseCourse, status: 'Published' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /: Giao tiếp$/ })).toBeEnabled());
    expect(sent('POST /api/manage/courses/c-3/publish')).toHaveLength(1);
  });

  it.each([
    ['publishes', 'Xuất bản ngay', 'POST', '/publish', 0],
    ['changes the visibility', 'Chuyển sang Riêng tư', 'PUT', '', 1],
    ['deletes', 'Xóa khóa học', 'DELETE', '', 1],
  ])('%s once, however fast it is pressed, and leaves other courses alone', async (_, name, method, end, questions) => {
    const { sent } = openApp();
    await loaded();
    fireEvent.click(more('Giao tiếp'));
    const item = within(screen.getByRole('group')).getByText(name).closest('button')!;
    const other = screen.getByRole('button', { name: 'Chuyển về Nháp: Tiếng Đức' });
    // In one go: nothing is drawn in between, so the button is not disabled yet.
    act(() => {
      item.click();
      item.click();
      other.click();
    });
    expect(confirm).toHaveBeenCalledTimes(questions);
    await settle();
    expect(sent(`${method} /api/manage/courses/c-3${end}`)).toHaveLength(1);
    expect(sent('POST /api/manage/courses/c-1/publish')).toHaveLength(1);
  });

  it('asks nothing while another change of the same course is under way', async () => {
    const { sent } = openApp();
    await loaded();
    fireEvent.click(more('Giao tiếp'));
    const menu = within(screen.getByRole('group'));
    const [publish, remove] = ['Xuất bản ngay', 'Xóa khóa học'].map((name) => menu.getByText(name).closest('button')!);
    act(() => {
      publish.click();
      remove.click();
    });
    await settle();
    expect(confirm).not.toHaveBeenCalled();
    expect(sent('DELETE /api/manage/courses/c-3')).toHaveLength(0);
  });

  it('can be pressed again after a question that was answered with no', async () => {
    const { sent } = openApp();
    await loaded();
    confirm.mockReturnValueOnce(false);
    choose('Giao tiếp', 'Xóa khóa học');
    choose('Giao tiếp', 'Xóa khóa học');
    expect(confirm).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(sent('DELETE /api/manage/courses/c-3')).toHaveLength(1));
  });

  it('stays locked after a lost answer until the list is loaded again', async () => {
    const { routes, server } = openApp();
    await loaded();
    routes['POST /api/manage/courses/c-3/publish'] = () => {
      server.courses = [german, { ...chineseCourse, status: 'Published' }];
      routes[LIST] = problem(429, 'Quá nhiều yêu cầu.');
      return noNetwork();
    };
    fireEvent.click(screen.getByRole('button', { name: 'Xuất bản ngay: Giao tiếp' }));
    expect(await screen.findByText(/chưa chắc thao tác đã được lưu/)).toBeInTheDocument();
    expect(await screen.findByText(/đang hiện dữ liệu tải lần trước/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất bản ngay: Giao tiếp' })).toBeDisabled();
    routes[LIST] = () => server.courses;
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByRole('button', { name: 'Chuyển về Nháp: Giao tiếp' })).toBeEnabled();
  });

  it('deletes it after the question of the settings tab, and puts the focus on the heading', async () => {
    const { sent, routes } = openApp();
    await loaded();
    confirm.mockReturnValueOnce(false);
    choose('Tiếng Đức', 'Xóa khóa học');
    expect(confirm.mock.lastCall?.[0]).toBe(
      'Xóa khóa học "Tiếng Đức"? Nếu người học đã thêm từ trong đó vào Ôn tập, thẻ ôn cũng mất, không lấy lại được.'
      + ' Bài về nhà đã giao và bài học viên đã nộp cũng mất.'
    );
    expect(sent('DELETE /api/manage/courses/c-1')).toHaveLength(0);
    expect(more('Tiếng Đức')).toHaveFocus();

    // It goes away also when the list cannot be loaded again.
    const remove = routes['DELETE /api/manage/courses/c-1'];
    routes['DELETE /api/manage/courses/c-1'] = (req) => {
      routes[LIST] = problem(429, 'Quá nhiều yêu cầu.');
      return remove(req);
    };
    choose('Tiếng Đức', 'Xóa khóa học');
    expect(await screen.findByText('Đã xóa khóa học.')).toBeInTheDocument();
    await waitFor(() => expect(titles()).toEqual(['Tiếng Anh', 'Giao tiếp']));
    expect(heading()).toHaveFocus();
    expect(await screen.findByText(/đang hiện dữ liệu tải lần trước/)).toBeInTheDocument();
    expect(titles()).toEqual(['Tiếng Anh', 'Giao tiếp']);
  });

  it('keeps the course and says why when it cannot be deleted', async () => {
    openApp('/manage/courses', { extra: { 'DELETE /api/manage/courses/c-1': problem(409, 'Đang có người lưu.') } });
    await loaded();
    choose('Tiếng Đức', 'Xóa khóa học');
    expect(await screen.findByRole('alert')).toHaveTextContent('Đang có người lưu.');
    expect(titles()).toContain('Tiếng Đức');
  });

  it('changes the visibility with what the server has now, after a question', async () => {
    const { server, sent } = openApp();
    await loaded();
    server.courses = [{ ...german, title: 'Tên mới', description: 'Người khác vừa sửa' }, english, chineseCourse];
    confirm.mockReturnValueOnce(false);
    choose('Tiếng Đức', 'Chuyển sang Công khai');
    expect(confirm.mock.lastCall?.[0]).toBe(
      'Đặt "Tiếng Đức" ở chế độ Công khai? Ai cũng sẽ thấy khóa này và tự đăng ký học được, không cần mã mời.'
    );
    await settle();
    expect(sent('PUT /api/manage/courses/c-1')).toHaveLength(0);

    choose('Tiếng Đức', 'Chuyển sang Công khai');
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(sent('PUT /api/manage/courses/c-1').map((c) => c.body)).toEqual([
      {
        title: 'Tên mới', slug: 'khoa-c-1', description: 'Người khác vừa sửa', level: 'Beginner', orderIndex: 3, sequentialLock: true,
        languageCode: 'zh', track: 'HSK', visibility: 'Public',
      },
    ]);
    await waitFor(() => expect(card('Tên mới').queryByText('Riêng tư')).not.toBeInTheDocument());

    choose('Giao tiếp', 'Chuyển sang Riêng tư');
    expect(confirm.mock.lastCall?.[0]).toBe(
      'Đặt "Giao tiếp" ở chế độ Riêng tư? Người đã đăng ký vẫn học tiếp như cũ. Người mới phải có mã mời.'
    );
    expect(await card('Giao tiếp').findByText('Riêng tư')).toBeInTheDocument();
  });

  it('says so when the API did not make it private, and sends nothing when the course cannot be loaded', async () => {
    const { routes, sent } = openApp('/manage/courses', { extra: { 'PUT /api/manage/courses/c-2': () => english } });
    await loaded();
    choose('Tiếng Anh', 'Chuyển sang Riêng tư');
    expect(await screen.findByRole('alert')).toHaveTextContent(/CHƯA thành Riêng tư/);

    routes['GET /api/manage/courses/c-3'] = problem(404, 'Không tìm thấy khóa học.');
    choose('Giao tiếp', 'Chuyển sang Riêng tư');
    expect(await screen.findByText('Không tìm thấy khóa học.')).toBeInTheDocument();
    expect(sent('PUT /api/manage/courses/c-3')).toHaveLength(0);
  });

  it('edits it in a window, starting from what the server has now, and asks before typed text is lost', async () => {
    const { server, sent } = openApp();
    await loaded();
    server.courses = [{ ...german, description: 'Người khác vừa sửa' }, english, chineseCourse];
    choose('Tiếng Đức', 'Sửa thông tin khóa');
    const box = within(screen.getByRole('dialog', { name: 'Sửa thông tin khóa học' }));
    await waitFor(() => expect(box.getByLabelText('Mô tả khóa học')).toHaveValue('Người khác vừa sửa'));
    fireEvent.change(box.getByLabelText('Tên khóa học'), { target: { value: 'Tiếng Đức A1' } });

    confirm.mockReturnValueOnce(false);
    fireEvent.click(box.getByRole('button', { name: 'Hủy' }));
    expect(confirm.mock.calls).toEqual([['Thông tin khóa học chưa lưu, đóng cửa sổ là mất phần vừa nhập. Vẫn đóng?']]);
    expect(box.getByLabelText('Tên khóa học')).toHaveValue('Tiếng Đức A1');

    fireEvent.click(box.getByRole('button', { name: 'Lưu khóa học' }));
    expect(await screen.findByText('Đã lưu thông tin khóa học.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent('PUT /api/manage/courses/c-1').map((c) => c.body)).toMatchObject([{ title: 'Tiếng Đức A1', description: 'Người khác vừa sửa' }]);
    expect(await screen.findByRole('heading', { name: 'Tiếng Đức A1' })).toBeInTheDocument();
    expect(more('Tiếng Đức A1')).toHaveFocus();
    expect(where()).toBe('/manage/courses');
  });

  it('never creates a course when the one in the window is deleted elsewhere', async () => {
    const { server, sent, routes } = openApp();
    await loaded();
    server.courses = [english];
    routes['PUT /api/manage/courses/c-1'] = problem(404, 'Không tìm thấy khóa học.');
    choose('Tiếng Đức', 'Sửa thông tin khóa');
    await waitFor(() => expect(titles()).toEqual(['Tiếng Anh']));
    fireEvent.change(screen.getByLabelText('Tên khóa học'), { target: { value: 'Khác' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu khóa học' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy khóa học.');
    expect(sent('POST /api/manage/courses')).toHaveLength(0);
  });

  it('shows the invite code in a window', async () => {
    openApp();
    await loaded();
    choose('Tiếng Đức', 'Mã mời');
    const box = within(screen.getByRole('dialog', { name: 'Mời vào khóa Tiếng Đức' }));
    expect(await box.findByRole('textbox', { name: 'Mã' })).toHaveValue('ABCDE-23456');
    fireEvent.click(box.getByRole('button', { name: 'Đóng hộp thoại' }));
    expect(more('Tiếng Đức')).toHaveFocus();
  });
});

describe('The filter', () => {
  const status = () => screen.getAllByRole('status').map((s) => s.textContent).filter((text) => text?.startsWith('Hiện'));

  it.each([
    ['tieng', ['Tiếng Đức', 'Tiếng Anh']],
    [' DUC ', ['Tiếng Đức']],
    ['đức', ['Tiếng Đức']],
    ['binh', []],
  ])('finds "%s" by name, and never by the author for someone who does not see them', async (text, found) => {
    const { calls } = openApp();
    await loaded();
    await settle();
    const before = calls.length;
    type(text);
    expect(titles()).toEqual(found);
    expect(status()).toEqual([`Hiện ${found.length}/3 khóa`]);
    await settle();
    expect(calls).toHaveLength(before);
  });

  it('finds by the author for Admin', async () => {
    openApp('/manage/courses', { role: 'Admin' });
    await loaded();
    type('do binh');
    expect(titles()).toEqual(['Tiếng Anh']);
  });

  it('narrows down by status and visibility, together, and in the address', async () => {
    openApp('/manage/courses', { courses: [german, english, chineseCourse, course('c-4', 'Khóa cũ', { visibility: undefined })] });
    await loaded();
    expect(status()).toEqual([]);
    pick('Trạng thái', 'Draft');
    expect(titles()).toEqual(['Giao tiếp', 'Khóa cũ']);
    pick('Trạng thái', 'Published');
    expect(titles()).toEqual(['Tiếng Đức', 'Tiếng Anh']);
    pick('Chế độ', 'Public');
    expect(titles()).toEqual(['Tiếng Anh']);
    pick('Trạng thái', '');
    // A course of an older API is neither.
    expect(titles()).toEqual(['Tiếng Anh', 'Giao tiếp']);
    pick('Chế độ', 'Private');
    expect(titles()).toEqual(['Tiếng Đức']);
    type('anh');
    expect(titles()).toEqual([]);
    await waitFor(() => expect(where()).toBe('/manage/courses?q=anh&visibility=Private'));
  });

  it('says when nothing matches, and can be cleared', async () => {
    openApp('/manage/courses?q=zzz&status=Draft');
    expect(await screen.findByText('Không có khóa nào khớp với bộ lọc.')).toBeInTheDocument();
    expect(screen.queryByText(/Chưa có khóa học nào/)).not.toBeInTheDocument();
    expect(search()).toHaveValue('zzz');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(titles()).toHaveLength(3);
    expect(search()).toHaveValue('');
    expect(heading()).toHaveFocus();
    await waitFor(() => expect(where()).toBe('/manage/courses'));
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).not.toBeInTheDocument();
  });

  it('ignores what it does not know in the address', async () => {
    openApp('/manage/courses?status=published&visibility=toString');
    await loaded();
    expect(titles()).toHaveLength(3);
    expect(status()).toEqual([]);
    expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toHaveValue('');
  });

  it('is still there after Back from a course, and typing adds no steps to go back through', async () => {
    openApp();
    await loaded();
    const addStep = vi.spyOn(window.history, 'pushState');
    for (const text of ['d', 'du', 'duc']) {
      type(text);
      await waitFor(() => expect(where()).toBe(`/manage/courses?q=${text}`));
    }
    pick('Trạng thái', 'Published');
    await waitFor(() => expect(where()).toBe('/manage/courses?q=duc&status=Published'));
    expect(addStep).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Soạn bài: Tiếng Đức' }));
    await waitFor(() => expect(where()).toBe('/manage/courses/c-1'));
    act(() => window.history.back());
    await waitFor(() => expect(search()).toHaveValue('duc'));
    expect(where()).toBe('/manage/courses?q=duc&status=Published');
    expect(titles()).toEqual(['Tiếng Đức']);
  });

  it('is gone after a press on the menu, and there again after Back', async () => {
    openApp();
    await loaded();
    type('duc');
    pick('Trạng thái', 'Published');
    await waitFor(() => expect(where()).toBe('/manage/courses?q=duc&status=Published'));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Quản lý' }));
    await waitFor(() => expect(titles()).toHaveLength(3));
    expect(where()).toBe('/manage/courses');
    expect(search()).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toHaveValue('');
    act(() => window.history.back());
    await waitFor(() => expect(search()).toHaveValue('duc'));
    expect(titles()).toEqual(['Tiếng Đức']);
  });

  it('takes a card away that does not match any more: the message stays, the focus goes to the heading', async () => {
    openApp('/manage/courses?status=Published');
    await loaded();
    const button = screen.getByRole('button', { name: 'Chuyển về Nháp: Tiếng Đức' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(titles()).toEqual(['Tiếng Anh']));
    expect(screen.getByText('Đã chuyển khóa "Tiếng Đức" về trạng thái Nháp.')).toBeInTheDocument();
    expect(heading()).toHaveFocus();
    expect(status()).toEqual(['Hiện 1/3 khóa']);
  });

  it('leaves the focus where the user has put it meanwhile', async () => {
    openApp('/manage/courses?status=Published');
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển về Nháp: Tiếng Đức' }));
    search().focus();
    await waitFor(() => expect(titles()).toEqual(['Tiếng Anh']));
    expect(search()).toHaveFocus();
  });

  it('is not there without a course', async () => {
    openApp('/manage/courses?q=duc', { courses: [] });
    expect(await screen.findByText(/Chưa có khóa học nào/)).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/khớp với bộ lọc/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo khóa học' }));
    expect(screen.getByRole('dialog', { name: 'Tạo khóa học mới' })).toBeInTheDocument();
  });
});

describe('Where the menu opens', () => {
  /** On a phone 640px high, with a header and a bottom bar. The list is 330px high. */
  async function openMenuAt(top: number) {
    const root = document.documentElement.style;
    root.setProperty('--header-height', '64px');
    root.setProperty('--bottom-bar-height', '57px');
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(640);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(330);
    openApp();
    await loaded();
    vi.spyOn(more('Tiếng Đức'), 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 44 } as DOMRect);
    fireEvent.click(more('Tiếng Đức'));
    return screen.getByRole('group').style;
  }
  afterEach(() => document.documentElement.removeAttribute('style'));

  it('below the button when it fits there', async () => {
    const { top, bottom } = await openMenuAt(100);
    expect([top, bottom]).toEqual(['calc(100% + 4px)', '']);
  });

  it('above it near the bottom bar', async () => {
    const { top, bottom } = await openMenuAt(500);
    expect([top, bottom]).toEqual(['', 'calc(100% + 4px)']);
  });

  it('never higher than the room there is, so that all of it can be scrolled to', async () => {
    const { bottom, maxHeight } = await openMenuAt(330);
    expect(bottom).toBe('calc(100% + 4px)');
    expect(maxHeight).toBe('min(24rem, 258px)');
  });
});
