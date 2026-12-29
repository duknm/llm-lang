// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm ca đóng cửa sổ tạo khóa, hủy hoặc lưu ngay sau khi soạn tiếp
// 2026-12-29: soạn quiz là một trang: rời thì hỏi, bản nháp được giữ
// 2026-12-29: thêm ca từ màn thêm bài về chương, lời báo cũ, nháp giữ bản gốc, mục lục cuộn tới mục đang mở, chương và xuất bản chạy đúng
// 2026-12-29: tạo file, đường dẫn của khu Quản lý, mục lục, hỏi trước khi rời màn đang soạn, bản nháp bài giảng

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken, TOKEN_STORAGE_KEY } from '@/api/client';
import { lessonDraftKey, readLessonDraft } from '@/lib/authorDraft';
import { fakeApi } from '@/test/fakeApi';

const person = (id: string, role = 'Author') => ({ id, email: `${id}@example.test`, displayName: id, role, createdAt: '2026-01-01T00:00:00Z' });
const an = person('u-an');
const binh = person('u-binh');
const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: null };

const summary = (id: string, title: string) => ({ id, title, orderIndex: 1, isCompleted: false, isLocked: false });
const chapter = (id: string, title: string, lessons: unknown[]) => ({ id, courseId: 'c-1', title, orderIndex: 1, lessons });
const course = (id = 'c-1', extra: object = {}) => ({
  id, ownerId: 'u-an', ownerName: 'An', slug: `khoa-${id}`, title: id === 'c-1' ? 'Khóa một' : 'Khóa hai', description: '', level: 'Beginner',
  languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Draft', visibility: 'Public', orderIndex: 1, chapterCount: 2, lessonCount: 3,
  completedLessons: 0, progressPercent: 0, isEnrolled: false, sequentialLock: false,
  chapters: [
    chapter('ch-1', 'Chào hỏi', [summary('l-1', 'Xin chào'), summary('l-2', 'Tạm biệt')]),
    chapter('ch-2', 'Số đếm', [summary('l-3', 'Từ một đến mười')]),
  ],
  ...extra,
});
const lesson = (id: string, title: string, extra: object = {}) => ({
  id, chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa-c-1', courseTitle: 'Khóa một', chapterTitle: 'Chào hỏi', title,
  contentMarkdown: `Nội dung ${title}`, videoUrl: null, orderIndex: 1, language: chinese, words: [], isCompleted: false,
  quiz: { questionCount: 1, passPercent: 80, bestScorePercent: null }, ...extra,
});
const quiz = (version: number) => ({
  version, passPercent: 80,
  questions: [{ id: 'q-1', type: 'SingleChoice', prompt: 'Chọn nghĩa', audioText: null, options: ['sai', 'đúng'], answers: ['đúng'], explanation: null, wordText: null }],
});
const learners = {
  total: 2,
  learners: ['Zung', 'Bo'].map((name) => ({
    userId: name, displayName: name, email: `${name}@example.test`, enrolledAt: '2026-12-01T00:00:00Z', completedLessons: 0,
    totalLessons: 3, progressPercent: 0, lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0,
  })),
};
const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });

const COURSE = '/manage/courses/c-1';
const DRAFT_KEY = lessonDraftKey('u-an', 'l-1');
const REMEMBERED = 'llm_last_managed_course_u-an';

type Routes = Record<string, () => unknown>;

/** `routes` can be changed while the app runs. */
function openApp(path: string, extra: Routes = {}) {
  setStoredToken('jwt');
  const routes: Routes = {
    'GET /api/auth/me': () => an,
    'GET /api/languages': () => [chinese],
    'GET /api/courses': () => [],
    'GET /api/manage/courses': () => [course(), course('c-2')],
    'GET /api/manage/courses/c-1': () => course(),
    'GET /api/manage/courses/c-2': () => course('c-2', { chapters: [] }),
    'GET /api/manage/stats': () => ({ scope: 'author', publishedCourses: 0, draftCourses: 2, totalLessons: 3, totalLearners: 0 }),
    'GET /api/manage/courses/c-1/learners': () => learners,
    'GET /api/manage/courses/c-1/weak-words': () => ({ language: null, attemptedLearners: 0, total: 0, items: [] }),
    'GET /api/lessons/l-1': () => lesson('l-1', 'Xin chào'),
    'GET /api/lessons/l-2': () => lesson('l-2', 'Tạm biệt'),
    'GET /api/manage/lessons/l-1/quiz': () => quiz(1),
    'GET /api/manage/lessons/l-1/words': () => ({ version: 1, words: [{ id: 'w-1', text: '你好', textAlt: null, reading: null, meaningVi: 'xin chào', example: null }] }),
    'GET /api/review-cards/courses': () => [],
    'GET /api/word-lists': () => [],
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', path);
  render(<App />);
  return { routes, calls, sent: (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route) };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const follow = async (name: string | RegExp, within_ = screen as Pick<typeof screen, 'findByRole'>) =>
  fireEvent.click(await within_.findByRole('link', { name }));
const tree = () => within(screen.getByRole('navigation', { name: 'Mục lục khóa học' }));
const where = () => window.location.pathname + window.location.search;
const titleBox = () => screen.findByLabelText<HTMLInputElement>('Tiêu đề bài học');
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));
const confirm = vi.fn<(question?: string) => boolean>();

/** Opens the lecture of the first lesson and changes its title. */
async function startEditing(extra: Routes = {}, path = `${COURSE}?lesson=l-1`) {
  const app = openApp(path, extra);
  await press('Sửa bài giảng');
  fireEvent.change(await titleBox(), { target: { value: 'Đang sửa' } });
  return app;
}

beforeEach(() => {
  confirm.mockReset().mockReturnValue(false);
  vi.spyOn(window, 'confirm').mockImplementation(confirm);
});
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing.
  confirm.mockReturnValue(true);
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('Addresses', () => {
  it('sends old links to a class to its new address, with the sort order', async () => {
    openApp(`${COURSE}/progress?sort=name`);
    expect(await screen.findByRole('heading', { name: 'Người học (2)' })).toBeInTheDocument();
    expect(where()).toBe(`${COURSE}/learners?sort=name`);
    expect(screen.getAllByRole('link', { name: /^(Zung|Bo)$/ }).map((link) => link.textContent)).toEqual(['Bo', 'Zung']);
  });

  it('/manage opens the first course, and the one opened last from then on', async () => {
    openApp('/manage');
    await waitFor(() => expect(where()).toBe(COURSE));
    await press(/Đổi khóa học/);
    await follow('Khóa hai');
    expect(await screen.findByRole('heading', { name: 'Khóa hai' })).toBeInTheDocument();
    expect(localStorage.getItem(REMEMBERED)).toBe('c-2');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Quản lý' }));
    await waitFor(() => expect(where()).toBe('/manage/courses/c-2'));
  });

  it('/manage forgets a course that is gone, and says so once', async () => {
    localStorage.setItem(REMEMBERED, 'c-gone');
    openApp('/manage');
    expect(await screen.findByRole('alert')).toHaveTextContent('Khóa bạn mở lần trước đã bị xóa');
    expect(where()).toBe('/manage/courses');
    expect(localStorage.getItem(REMEMBERED)).toBeNull();
    await settle();
    expect(where()).toBe('/manage/courses');
    expect(screen.getByRole('alert')).toHaveTextContent('Khóa bạn mở lần trước đã bị xóa');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Quản lý' }));
    await waitFor(() => expect(where()).toBe(COURSE));
  });

  it('/manage remembers the course when the list cannot be loaded', async () => {
    localStorage.setItem(REMEMBERED, 'c-2');
    const { routes } = openApp('/manage', { 'GET /api/manage/courses': problem(429, 'Quá nhiều yêu cầu.') });
    expect(await screen.findByText(/Quá nhiều yêu cầu/)).toBeInTheDocument();
    expect(localStorage.getItem(REMEMBERED)).toBe('c-2');
    routes['GET /api/manage/courses'] = () => [course(), course('c-2')];
    await press('Tải lại');
    await waitFor(() => expect(where()).toBe('/manage/courses/c-2'));
  });

  it('/manage does not forget a course that an older list has not got, when the new one cannot be loaded', async () => {
    const menu = () => within(screen.getByRole('navigation', { name: 'Menu chính' }));
    const { routes } = openApp('/manage/courses');
    await screen.findByRole('link', { name: 'Khóa hai' });
    fireEvent.click(menu().getByRole('link', { name: 'Khóa học' }));
    await waitFor(() => expect(where()).toBe('/courses'));
    // Created in another tab.
    localStorage.setItem(REMEMBERED, 'c-3');
    routes['GET /api/manage/courses'] = problem(429, 'Quá nhiều yêu cầu.');
    const later = Date.now() + 3_600_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);

    fireEvent.click(menu().getByRole('link', { name: 'Quản lý' }));
    expect(await screen.findByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(where()).toBe('/manage');
    expect(localStorage.getItem(REMEMBERED)).toBe('c-3');
    routes['GET /api/manage/courses'] = () => [course(), course('c-3')];
    await press('Tải lại');
    await waitFor(() => expect(where()).toBe('/manage/courses/c-3'));
  });

  it('/manage offers to create the first course', async () => {
    openApp('/manage', { 'GET /api/manage/courses': () => [] });
    await press('Tạo khóa học');
    expect(screen.getByRole('dialog', { name: 'Tạo khóa học mới' })).toBeInTheDocument();
  });

  it('a link to a course that is gone says so in place, leads to the others, and is not remembered', async () => {
    localStorage.setItem(REMEMBERED, 'c-gone');
    openApp('/manage/courses/c-gone', { 'GET /api/manage/courses/c-gone': problem(404, 'Không có khóa này.') });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(where()).toBe('/manage/courses/c-gone');
    expect(localStorage.getItem(REMEMBERED)).toBeNull();
    await follow('Tất cả khóa học');
    expect(await screen.findByRole('link', { name: 'Khóa hai' })).toHaveAttribute('href', '/manage/courses/c-2');
  });

  it('changing the course keeps the tab', async () => {
    openApp(`${COURSE}/settings`);
    await press(/Đổi khóa học/);
    await follow('Khóa hai');
    await waitFor(() => expect(where()).toBe('/manage/courses/c-2/settings'));
    await waitFor(() => expect(screen.getByLabelText('Tên khóa học')).toHaveValue('Khóa hai'));
  });

  it.each([
    ['?lesson=nope', 'Không tìm thấy bài học này trong khóa.'],
    ['?chapter=nope', 'Không tìm thấy chương này trong khóa.'],
  ])('says that there is no %s, and keeps the list', async (query, text) => {
    openApp(COURSE + query);
    expect(await screen.findByText(new RegExp(text))).toBeInTheDocument();
    expect(tree().getByRole('link', { name: /Chào hỏi/ })).toBeInTheDocument();
  });

  it('Back leads to the lesson before, not through the tabs of a lesson', async () => {
    openApp(`${COURSE}?chapter=ch-1`);
    await follow('Tạm biệt', within(await screen.findByRole('region', { name: 'Nội dung đang chọn' })));
    await follow('Từ vựng');
    await waitFor(() => expect(where()).toBe(`${COURSE}?lesson=l-2&tab=words`));
    await follow('Quiz');
    await waitFor(() => expect(where()).toBe(`${COURSE}?lesson=l-2&tab=quiz`));
    act(() => window.history.back());
    await waitFor(() => expect(where()).toBe(`${COURSE}?chapter=ch-1`));
    expect(await screen.findByRole('heading', { name: 'Chào hỏi' })).toBeInTheDocument();
  });

  it('shows the menu of a logged in user before the session is checked', async () => {
    openApp('/courses', { 'GET /api/auth/me': () => new Promise(() => {}) });
    expect(screen.getByRole('list', { name: 'Tài khoản' })).toBeInTheDocument();
    expect(screen.getAllByRole('navigation', { name: 'Menu chính' })).toHaveLength(1);
  });
});

describe('The list of a course', () => {
  it('opens the chapter of the first screen, and folds it with the arrow or a second press on its name', async () => {
    openApp(COURSE);
    await screen.findByRole('heading', { name: 'Chào hỏi' });
    const arrow = tree().getByRole('button', { name: 'Bài của chương Chào hỏi' });
    expect(arrow).toHaveAttribute('aria-expanded', 'true');
    expect(tree().queryByRole('link', { name: 'Từ một đến mười' })).not.toBeInTheDocument();
    fireEvent.click(arrow);
    expect(tree().queryByRole('link', { name: 'Xin chào' })).not.toBeInTheDocument();
    expect(where()).toBe(COURSE);

    fireEvent.click(tree().getByRole('link', { name: /Số đếm/ }));
    await waitFor(() => expect(where()).toBe(`${COURSE}?chapter=ch-2`));
    expect(tree().getByRole('link', { name: 'Từ một đến mười' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Số đếm' })).toBeInTheDocument();
    fireEvent.click(tree().getByRole('link', { name: /Số đếm/ }));
    expect(tree().queryByRole('link', { name: 'Từ một đến mười' })).not.toBeInTheDocument();
    expect(where()).toBe(`${COURSE}?chapter=ch-2`);
  });

  it('the name of the chapter leads back from adding a lesson, and asks first once something is typed', async () => {
    openApp(`${COURSE}?chapter=ch-1&new=1`);
    await titleBox();
    fireEvent.click(tree().getByRole('link', { name: /Chào hỏi/ }));
    expect(await screen.findByRole('heading', { name: 'Chào hỏi' })).toBeInTheDocument();
    expect(where()).toBe(`${COURSE}?chapter=ch-1`);
    expect(tree().getByRole('link', { name: 'Xin chào' })).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();

    await follow('Thêm bài học');
    fireEvent.change(await titleBox(), { target: { value: 'Bài dở' } });
    fireEvent.click(tree().getByRole('link', { name: /Chào hỏi/ }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(where()).toBe(`${COURSE}?chapter=ch-1&new=1`);
    expect(await titleBox()).toHaveValue('Bài dở');
  });

  it('scrolls to what is chosen only when it is out of sight, and never when a chapter is folded', async () => {
    /** Where the chosen row is on the screen. The list shows from 100, below its search box, to 500. */
    let row = { top: 900, bottom: 940 };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [top, bottom] = this.hasAttribute('aria-current')
        ? [row.top, row.bottom]
        : this.tagName === 'SECTION' ? [0, 500] : this.querySelector('input[type=search]') ? [0, 100] : [0, 0];
      return { top, bottom, height: bottom - top } as DOMRect;
    });
    openApp(`${COURSE}?lesson=l-3`);
    const pane = await screen.findByRole('region', { name: 'Mục lục' });
    await waitFor(() => expect(pane.scrollTop).toBeGreaterThanOrEqual(440));
    expect(pane.scrollTop).toBeLessThan(480);

    pane.scrollTop = 300;
    await press('Bài của chương Chào hỏi');
    await press('Bài của chương Chào hỏi');
    expect(pane.scrollTop).toBe(300);

    row = { top: 200, bottom: 240 };
    await press('Bài của chương Chào hỏi');
    await follow('Tạm biệt', tree());
    await waitFor(() => expect(where()).toContain('l-2'));
    expect(pane.scrollTop).toBe(300);

    // Behind the search box.
    row = { top: 50, bottom: 90 };
    await follow('Xin chào', tree());
    await waitFor(() => expect(pane.scrollTop).toBeLessThanOrEqual(250));
    expect(pane.scrollTop).toBeGreaterThan(210);
  });

  it('finds lessons without accents, and a chapter with all its lessons', async () => {
    openApp(COURSE);
    const search = await screen.findByRole('searchbox', { name: 'Tìm bài hoặc chương' });
    const names = () => tree().queryAllByRole('link').map((link) => link.textContent);
    fireEvent.change(search, { target: { value: 'TAM BIET' } });
    expect(names()).toEqual(['Chào hỏi1 bài', 'Tạm biệt']);
    fireEvent.change(search, { target: { value: 'so dem' } });
    expect(names()).toEqual(['Số đếm1 bài', 'Từ một đến mười']);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(names()).toEqual([]);
    expect(screen.getByText('Không có bài hay chương nào khớp.')).toBeInTheDocument();
  });

  it('invites to add a chapter or import a file when the course is empty', async () => {
    openApp('/manage/courses/c-2');
    await press('Thêm chương đầu tiên');
    expect(screen.getByRole('dialog', { name: 'Thêm chương' })).toBeInTheDocument();
    expect(button('Nhập từ file')).toBeInTheDocument();
  });

  it('shows the lecture, the words and the quiz with its answers', async () => {
    openApp(`${COURSE}?lesson=l-1`);
    expect(await screen.findByText('Nội dung Xin chào')).toBeInTheDocument();
    await follow('Từ vựng');
    expect(await screen.findByText('Bài này chưa có từ vựng.')).toBeInTheDocument();
    await follow('Quiz');
    expect(await screen.findByText('(đáp án đúng)')).toBeInTheDocument();
    expect(screen.getByText('đúng').closest('li')).toHaveTextContent('(đáp án đúng)');
    expect(screen.getByRole('link', { name: 'Sửa quiz' })).toBeInTheDocument();
  });

  it('the quiz editor loads the quiz itself, and keeps that version whatever is loaded later', async () => {
    let version = 1;
    const { sent, routes } = openApp(`${COURSE}?lesson=l-1&tab=quiz`, { 'GET /api/manage/lessons/l-1/quiz': () => quiz(version) });
    routes['PUT /api/manage/lessons/l-1/quiz'] = () => quiz(4);
    await screen.findByText('(đáp án đúng)');
    version = 2;
    await follow('Sửa quiz');
    const save = await screen.findByRole('button', { name: 'Lưu quiz' });
    version = 3;
    const loads = sent('GET /api/manage/courses/c-1').length;
    const later = Date.now() + 3_600_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(sent('GET /api/manage/courses/c-1').length).toBeGreaterThan(loads));
    await settle();
    expect(sent('GET /api/manage/lessons/l-1/quiz')).toHaveLength(2);
    fireEvent.click(save);
    await waitFor(() => expect(sent('PUT /api/manage/lessons/l-1/quiz')).toHaveLength(1));
    expect(sent('PUT /api/manage/lessons/l-1/quiz')[0].body).toMatchObject({ version: 2 });
  });
});

describe('Leaving a lesson that is being edited', () => {
  const ways: [string, () => unknown][] = [
    ['another lesson', () => fireEvent.click(tree().getByRole('link', { name: 'Tạm biệt' }))],
    ['a tab of the lesson', () => follow('Quiz')],
    ['a tab of the course', () => follow('Học viên')],
    ['another course', async () => { await press(/Đổi khóa học/); await follow('Khóa hai'); }],
    ['the menu', () => fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Khóa học' }))],
    ['Back', () => act(() => window.history.back())],
    ['logging out', () => fireEvent.click(screen.getAllByTitle('Đăng xuất')[0])],
  ];

  it.each(ways)('by %s: asks once; no keeps the text and the address, yes leaves and keeps the draft', async (_, leave) => {
    openApp(`${COURSE}?chapter=ch-1`);
    await follow('Xin chào', within(await screen.findByRole('region', { name: 'Nội dung đang chọn' })));
    await press('Sửa bài giảng');
    fireEvent.change(await titleBox(), { target: { value: 'Đang sửa' } });
    const here = where();

    await leave();
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    await settle();
    expect(confirm.mock.calls[0][0]).toContain('Bản nháp được giữ trên máy này');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(where()).toBe(here);
    expect(await titleBox()).toHaveValue('Đang sửa');

    confirm.mockReturnValue(true);
    await leave();
    await waitFor(() => expect(where()).not.toBe(here));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(readLessonDraft(DRAFT_KEY)?.content.title).toBe('Đang sửa');
  });

  it('asks again when Back is pressed again after a no', async () => {
    openApp(`${COURSE}?chapter=ch-1`);
    await follow('Xin chào', within(await screen.findByRole('region', { name: 'Nội dung đang chọn' })));
    await press('Sửa bài giảng');
    fireEvent.change(await titleBox(), { target: { value: 'Đang sửa' } });
    for (const times of [1, 2, 3]) {
      act(() => window.history.back());
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(times));
      await settle();
      expect(where()).toBe(`${COURSE}?lesson=l-1`);
    }
  });

  it('warns before closing the tab, only while something is not saved', async () => {
    openApp(`${COURSE}?lesson=l-1`);
    const isWarned = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    await press('Sửa bài giảng');
    const title = await titleBox();
    expect(isWarned()).toBe(false);
    fireEvent.change(title, { target: { value: 'Đang sửa' } });
    expect(isWarned()).toBe(true);
    fireEvent.change(title, { target: { value: 'Xin chào' } });
    expect(isWarned()).toBe(false);
  });

  it('says that the text will be lost when the browser cannot keep it', async () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Full.', 'QuotaExceededError');
    });
    await startEditing();
    expect(await screen.findByText(/Trình duyệt không giữ được bản nháp/)).toBeInTheDocument();
    await follow('Quiz');
    expect(confirm.mock.calls[0][0]).toMatch(/mất phần vừa soạn/);
    expect(confirm.mock.calls[0][0]).not.toMatch(/được giữ/);
  });

  it('does not hold up the end of the session, also in another tab, and asks nothing', async () => {
    await startEditing();
    setStoredToken(null);
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(confirm).not.toHaveBeenCalled();
    expect(readLessonDraft(DRAFT_KEY)?.content.title).toBe('Đang sửa');
  });

  it('never writes the draft for someone else who logs in meanwhile, nor for nobody', async () => {
    const { routes } = await startEditing();
    routes['GET /api/auth/me'] = () => binh;
    setStoredToken('jwt-binh');
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
    await screen.findByRole('button', { name: 'Sửa bài giảng' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((key) => key?.startsWith('llm_author_draft_'));
    expect(keys).toEqual([DRAFT_KEY]);
    // Not offered to them either.
    await press('Sửa bài giảng');
    expect(await titleBox()).toHaveValue('Xin chào');
  });

  it('asks nothing after saving, and removes the draft', async () => {
    const { sent } = await startEditing({ 'PUT /api/manage/lessons/l-1': () => undefined });
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(readLessonDraft(DRAFT_KEY)).not.toBeNull();
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
    expect(sent('PUT /api/manage/lessons/l-1')[0].body).toMatchObject({ title: 'Đang sửa', chapterId: 'ch-1', orderIndex: 1 });
    await follow('Quiz');
    await waitFor(() => expect(where()).toContain('tab=quiz'));
    expect(confirm).not.toHaveBeenCalled();
    expect(readLessonDraft(DRAFT_KEY)).toBeNull();
  });

  it('"Hủy" asks before it removes the draft', async () => {
    await startEditing();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    fireEvent.click(button('Hủy'));
    expect(confirm.mock.lastCall?.[0]).toMatch(/Bản nháp trên máy cũng bị xóa/);
    expect(await titleBox()).toHaveValue('Đang sửa');
    expect(readLessonDraft(DRAFT_KEY)).not.toBeNull();
    confirm.mockReturnValue(true);
    fireEvent.click(button('Hủy'));
    expect(await screen.findByText('Nội dung Xin chào')).toBeInTheDocument();
    expect(readLessonDraft(DRAFT_KEY)).toBeNull();
  });

  it('opens the lesson that was just created, without a question', async () => {
    const added = summary('l-9', 'Bài thêm');
    const { routes } = openApp(`${COURSE}?chapter=ch-2&new=1`, { 'GET /api/lessons/l-9': () => lesson('l-9', 'Bài thêm') });
    routes['POST /api/manage/lessons'] = () => {
      routes['GET /api/manage/courses/c-1'] = () => course('c-1', { chapters: [...course().chapters, chapter('ch-3', 'Ba', [added])] });
      return { id: 'l-9' };
    };
    fireEvent.change(await titleBox(), { target: { value: 'Bài thêm' } });
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByRole('heading', { name: 'Bài thêm' })).toBeInTheDocument();
    expect(where()).toBe(`${COURSE}?lesson=l-9`);
    expect(screen.getByText('Đã lưu bài học.')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    expect(readLessonDraft(lessonDraftKey('u-an', 'new-ch-2'))).toBeNull();
  });

  it.each([
    ['the course form', `${COURSE}/settings`, null, 'Tên khóa học', 'Học viên'],
    ['the words', `${COURSE}?lesson=l-1&tab=words`, 'Sửa từ vựng', 'Dòng 1: Nghĩa', 'Học viên'],
  ])('%s: says that the changes will be lost', async (_, path, open, field, way) => {
    openApp(path);
    if (open) await press(open);
    const box = await screen.findByRole('textbox', { name: field });
    await follow(way);
    await waitFor(() => expect(where()).toBe(`${COURSE}/learners`));
    expect(confirm).not.toHaveBeenCalled();
    act(() => window.history.back());
    expect(box).not.toBeInTheDocument();

    if (open) await press(open);
    fireEvent.change(await screen.findByRole('textbox', { name: field }), { target: { value: 'Sửa dở' } });
    await follow(way);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0]).toMatch(/chưa lưu, rời trang là mất phần vừa sửa/);
    expect(screen.getByRole('textbox', { name: field })).toHaveValue('Sửa dở');
  });
});

describe('Taking up a draft again', () => {
  const store = (title: string, baseTitle = 'Xin chào', key = DRAFT_KEY) => {
    const text = (name: string) => ({ title: name, videoUrl: '', contentMarkdown: 'Nội dung Xin chào' });
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), owner: 'x', base: text(baseTitle), content: text(title) }));
  };

  it('goes on with it, and may still be left with a question', async () => {
    store('Bản nháp');
    openApp(`${COURSE}?lesson=l-1`);
    await press('Sửa bài giảng');
    expect(screen.queryByText(/sửa ở nơi khác/)).not.toBeInTheDocument();
    await press('Soạn tiếp');
    expect(await titleBox()).toHaveValue('Bản nháp');
    await follow('Quiz');
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('"Bỏ" removes it and starts from the server', async () => {
    store('Bản nháp');
    openApp(`${COURSE}?lesson=l-1`);
    await press('Sửa bài giảng');
    await press('Bỏ');
    expect(await titleBox()).toHaveValue('Xin chào');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it.each([
    ['given up', 'Hủy'],
    ['saved', 'Lưu bài học'],
  ])('is gone when it is %s at once, before this tab has written it', async (_, name) => {
    store('Bản nháp');
    openApp(`${COURSE}?lesson=l-1`, { 'PUT /api/manage/lessons/l-1': () => undefined });
    await press('Sửa bài giảng');
    await press('Soạn tiếp');
    confirm.mockReturnValue(true);
    fireEvent.click(button(name));
    await waitFor(() => expect(screen.queryByLabelText('Tiêu đề bài học')).not.toBeInTheDocument());
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('says when the lesson was changed elsewhere since', async () => {
    store('Bản nháp', 'Tên cũ');
    openApp(`${COURSE}?lesson=l-1`);
    await press('Sửa bài giảng');
    expect(await screen.findByText(/Bài đã được sửa ở nơi khác/)).toBeInTheDocument();
  });

  it('still says so after the draft was taken up and left again, until it is given up', async () => {
    store('Bản nháp', 'Tên cũ');
    openApp(`${COURSE}?lesson=l-1`);
    await press('Sửa bài giảng');
    await press('Soạn tiếp');
    fireEvent.change(await titleBox(), { target: { value: 'Bản nháp, thêm' } });
    confirm.mockReturnValue(true);
    await follow('Quiz');
    await follow('Bài giảng');
    expect(readLessonDraft(DRAFT_KEY)).toMatchObject({ base: { title: 'Tên cũ' }, content: { title: 'Bản nháp, thêm' } });

    await press('Sửa bài giảng');
    expect(await screen.findByText(/Bài đã được sửa ở nơi khác/)).toBeInTheDocument();
    // What is no change is still told by what the server has.
    await press('Soạn tiếp');
    fireEvent.change(await titleBox(), { target: { value: 'Xin chào' } });
    confirm.mockClear();
    await follow('Quiz');
    await follow('Bài giảng');
    expect(confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();

    // From here on it starts from the new text.
    await press('Sửa bài giảng');
    fireEvent.change(await titleBox(), { target: { value: 'Sửa lại' } });
    await follow('Quiz');
    expect(readLessonDraft(DRAFT_KEY)?.base.title).toBe('Xin chào');
  });

  it('says nothing about a draft that was saved after all, or is broken, or belongs to someone else', async () => {
    store('Xin chào');
    store('Của Bình', 'Xin chào', lessonDraftKey('u-binh', 'l-1'));
    openApp(`${COURSE}?lesson=l-1`);
    await press('Sửa bài giảng');
    expect(await titleBox()).toHaveValue('Xin chào');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    fireEvent.click(button('Hủy'));

    localStorage.setItem(DRAFT_KEY, '{broken');
    await press('Sửa bài giảng');
    expect(await titleBox()).toHaveValue('Xin chào');
  });

  it('a new lesson: says when the chapter has one with that name already', async () => {
    store('Tạm biệt', '', lessonDraftKey('u-an', 'new-ch-1'));
    openApp(`${COURSE}?chapter=ch-1&new=1`);
    expect(await screen.findByText(/Chương đã có một bài cùng tên/)).toBeInTheDocument();
  });
});

describe('What is loaded in the background', () => {
  it('starts from what the server has now, and does not replace what is being typed', async () => {
    const { routes } = openApp(`${COURSE}?lesson=l-1`);
    await screen.findByText('Nội dung Xin chào');
    routes['GET /api/lessons/l-1'] = () => lesson('l-1', 'Tên mới hơn');
    await press('Sửa bài giảng');
    const title = await titleBox();
    expect(title).toHaveValue('Tên mới hơn');
    fireEvent.change(title, { target: { value: 'Đang gõ' } });

    routes['GET /api/lessons/l-1'] = () => lesson('l-1', 'Tên mới nhất');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3_600_000);
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    await settle();
    expect(title).toHaveValue('Đang gõ');
    expect(title).toBeInTheDocument();
  });

  it('the course form follows the course until something is changed in it', async () => {
    const { routes, calls } = openApp(`${COURSE}/settings`);
    const title = await screen.findByLabelText('Tên khóa học');
    const track = screen.getByLabelText('Kỳ thi (tùy chọn)');
    const reload = async (next: string) => {
      routes['GET /api/manage/courses/c-1'] = () => course('c-1', { title: next });
      const later = Date.now() + 3_600_000;
      vi.spyOn(Date, 'now').mockReturnValue(later);
      const before = calls.length;
      act(() => void window.dispatchEvent(new Event('visibilitychange')));
      await waitFor(() => expect(calls.length).toBeGreaterThan(before));
      await screen.findByRole('heading', { name: next });
    };
    await reload('Tên một');
    expect(title).toHaveValue('Tên một');
    fireEvent.change(track, { target: { value: 'HSK' } });
    await reload('Tên hai');
    expect(title).toHaveValue('Tên một');
    fireEvent.click(button('Bỏ thay đổi'));
    expect(title).toHaveValue('Tên hai');
    expect(track).toHaveValue('');
  });
});

it('deleting a course leads to the list, also with changes in its form', async () => {
  const { routes } = openApp(`${COURSE}/settings`);
  fireEvent.change(await screen.findByLabelText('Tên khóa học'), { target: { value: 'Sửa dở' } });
  routes['DELETE /api/manage/courses/c-1'] = () => {
    routes['GET /api/manage/courses'] = () => [course('c-2')];
    routes['GET /api/manage/courses/c-1'] = problem(404, 'Không tìm thấy khóa học.');
    return undefined;
  };
  confirm.mockReturnValue(true);
  fireEvent.click(button('Xóa khóa học'));
  expect(await screen.findByText('Đã xóa khóa học.')).toBeInTheDocument();
  await waitFor(() => expect(where()).toBe('/manage/courses'));
  expect(await screen.findByRole('link', { name: 'Khóa hai' })).toBeInTheDocument();
  expect(screen.getByText('Đã xóa khóa học.')).toBeInTheDocument();
  // Only about the deletion.
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(REMEMBERED)).toBeNull();
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Khóa một' })).not.toBeInTheDocument());
});

describe('The message about the last change', () => {
  it('goes with the next thing that is opened: after saving, and after an error', async () => {
    await startEditing({ 'PUT /api/manage/lessons/l-1': () => undefined, 'DELETE /api/manage/lessons/l-2': problem(409, 'Đang có người lưu.') });
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
    await follow('Tạm biệt', tree());
    expect(await screen.findByText('Nội dung Tạm biệt')).toBeInTheDocument();
    expect(screen.queryByText('Đã lưu bài học.')).not.toBeInTheDocument();

    confirm.mockReturnValue(true);
    await press('Thao tác khác với bài');
    await press('Xóa bài học');
    expect(await screen.findByText('Đang có người lưu.')).toBeInTheDocument();
    await follow('Quiz');
    await waitFor(() => expect(screen.queryByText('Đang có người lưu.')).not.toBeInTheDocument());
  });

  it('is not kept by going Back to a page that once came with one', async () => {
    const { routes } = openApp(COURSE, { 'PUT /api/manage/lessons/l-1': () => undefined });
    routes['POST /api/manage/chapters'] = () => ({ id: 'ch-2' });
    await press('Thêm chương');
    fireEvent.change(screen.getByLabelText('Tên chương'), { target: { value: 'Số đếm' } });
    fireEvent.click(button('Lưu chương'));
    expect(await screen.findByText('Đã thêm chương.')).toBeInTheDocument();
    await waitFor(() => expect(where()).toBe(`${COURSE}?chapter=ch-2`));
    expect(screen.getByText('Đã thêm chương.')).toBeInTheDocument();

    fireEvent.click(tree().getByRole('link', { name: 'Xin chào' }));
    await press('Sửa bài giảng');
    await titleBox();
    expect(screen.queryByText('Đã thêm chương.')).not.toBeInTheDocument();
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
    act(() => window.history.back());
    await waitFor(() => expect(where()).toBe(`${COURSE}?chapter=ch-2`));
    await waitFor(() => expect(screen.queryByText('Đã lưu bài học.')).not.toBeInTheDocument());
  });
});

describe('Closing the window for a new course', () => {
  const ways: [string, () => void][] = [
    ['Escape', () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['the X', () => void fireEvent.click(button('Đóng hộp thoại'))],
    ['"Hủy"', () => void fireEvent.click(button('Hủy'))],
  ];
  const openWindow = async () => {
    openApp('/manage/courses');
    await press('Tạo khóa học');
  };
  const name = () => screen.queryByLabelText('Tên khóa học');

  it.each(ways)('with %s: asks nothing while it is empty', async (_, close) => {
    await openWindow();
    close();
    expect(name()).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each(ways)('with %s: asks once something was typed, and a no keeps it', async (_, close) => {
    await openWindow();
    fireEvent.change(name()!, { target: { value: 'Khóa mới' } });
    close();
    expect(confirm.mock.calls).toEqual([['Thông tin khóa học chưa lưu, đóng cửa sổ là mất phần vừa nhập. Vẫn đóng?']]);
    expect(name()).toHaveValue('Khóa mới');
    confirm.mockReturnValue(true);
    close();
    expect(name()).not.toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});

it('also asks when Escape comes right after the first letter, before the page is drawn again', async () => {
  openApp('/manage/courses');
  await press('Tạo khóa học');
  const box = screen.getByLabelText<HTMLInputElement>('Tên khóa học');
  // Without act(), which would finish all the work in between.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'K');
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  vi.unstubAllGlobals();
  expect(confirm).toHaveBeenCalledTimes(1);
  await settle();
  expect(box).toBeInTheDocument();
});

describe('Changes that work', () => {
  /** What the server has from now on. */
  const serve = (routes: Routes, extra: object) => {
    routes['GET /api/manage/courses/c-1'] = () => course('c-1', extra);
  };
  const [first, second] = course().chapters as ReturnType<typeof chapter>[];

  it('publishes a course, and makes it a draft again', async () => {
    const { routes, sent } = openApp(`${COURSE}/settings`);
    for (const [name, status, message, next] of [
      ['Xuất bản ngay', 'Published', 'Đã xuất bản khóa "Khóa một" cho người học!', 'Chuyển về Nháp'],
      ['Chuyển về Nháp', 'Draft', 'Đã chuyển khóa "Khóa một" về trạng thái Nháp.', 'Xuất bản ngay'],
    ]) {
      routes['POST /api/manage/courses/c-1/publish'] = () => {
        serve(routes, { status });
        return course('c-1', { status });
      };
      await press(name);
      expect(await screen.findByText(message)).toBeInTheDocument();
      await waitFor(() => expect(button(next)).toBeEnabled());
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(sent('POST /api/manage/courses/c-1/publish')).toHaveLength(2);
  });

  it.each([
    ['/manage', []],
    ['/manage/courses', [course('c-2')]],
  ])('creates a course from %s, and opens it', async (path, existing) => {
    const { routes, sent } = openApp(path, { 'GET /api/manage/courses': () => existing });
    routes['POST /api/manage/courses'] = () => {
      routes['GET /api/manage/courses'] = () => [...existing, course()];
      return course();
    };
    await press('Tạo khóa học');
    await screen.findByRole('option', { name: /Tiếng Trung/ });
    fireEvent.change(screen.getByLabelText('Tên khóa học'), { target: { value: 'Khóa một' } });
    fireEvent.change(screen.getByLabelText('Ngôn ngữ'), { target: { value: 'zh' } });
    fireEvent.click(button('Lưu khóa học'));
    expect(await screen.findByRole('heading', { name: 'Khóa một' })).toBeInTheDocument();
    expect(where()).toBe(COURSE);
    expect(screen.getByText(/^Đã lưu thông tin khóa học/)).toBeInTheDocument();
    expect(sent('POST /api/manage/courses').map((c) => c.body)).toMatchObject([{ title: 'Khóa một', languageCode: 'zh', visibility: 'Public' }]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('adds a chapter at the end, and opens it', async () => {
    const { routes, sent } = openApp(COURSE);
    routes['POST /api/manage/chapters'] = () => {
      serve(routes, { chapters: [first, second, chapter('ch-3', 'Màu sắc', [])] });
      return { id: 'ch-3' };
    };
    await press('Thêm chương');
    fireEvent.change(screen.getByLabelText('Tên chương'), { target: { value: ' Màu sắc ' } });
    fireEvent.click(button('Lưu chương'));
    expect(await screen.findByRole('heading', { name: 'Màu sắc' })).toBeInTheDocument();
    expect(where()).toBe(`${COURSE}?chapter=ch-3`);
    expect(screen.getByText('Đã thêm chương.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent('POST /api/manage/chapters').map((c) => c.body)).toEqual([{ courseId: 'c-1', title: 'Màu sắc', orderIndex: 2 }]);
  });

  it('renames a chapter in place', async () => {
    const { routes, sent } = openApp(`${COURSE}?chapter=ch-2`);
    routes['PUT /api/manage/chapters/ch-2'] = () => serve(routes, { chapters: [first, { ...second, title: 'Đếm số' }] });
    await press('Thao tác khác với chương');
    await press('Sửa chương');
    fireEvent.change(screen.getByLabelText('Tên chương'), { target: { value: 'Đếm số' } });
    fireEvent.click(button('Lưu chương'));
    expect(await screen.findByText('Đã lưu chương.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Đếm số' })).toBeInTheDocument();
    expect(tree().getByRole('link', { name: /Đếm số/ })).toBeInTheDocument();
    expect(where()).toBe(`${COURSE}?chapter=ch-2`);
    expect(sent('PUT /api/manage/chapters/ch-2').map((c) => c.body)).toEqual([{ courseId: 'c-1', title: 'Đếm số', orderIndex: 1 }]);
  });

  it.each([
    ['chapter', '?chapter=ch-2', 'DELETE /api/manage/chapters/ch-2', 'Đã xóa chương.', 'Số đếm', '', 'Chào hỏi', [first]],
    ['lesson', '?lesson=l-3', 'DELETE /api/manage/lessons/l-3', 'Đã xóa bài học.', 'Từ một đến mười', '?chapter=ch-2', 'Số đếm', [first, { ...second, lessons: [] }]],
  ])('deletes a %s once that is confirmed, and shows what is left', async (kind, query, route, message, name, nextQuery, nextHeading, left) => {
    const { routes, sent } = openApp(COURSE + query);
    routes[route] = () => serve(routes, { chapters: left });
    const remove = async () => {
      await press(kind === 'chapter' ? 'Thao tác khác với chương' : 'Thao tác khác với bài');
      await press(kind === 'chapter' ? 'Xóa chương' : 'Xóa bài học');
    };
    await remove();
    expect(confirm.mock.lastCall?.[0]).toContain(`"${name}"`);
    expect(sent(route)).toHaveLength(0);

    confirm.mockReturnValue(true);
    await remove();
    expect(await screen.findByRole('heading', { name: nextHeading })).toBeInTheDocument();
    expect(where()).toBe(COURSE + nextQuery);
    expect(screen.getByText(message)).toBeInTheDocument();
    await waitFor(() => expect(tree().queryByRole('link', { name: new RegExp(name) })).not.toBeInTheDocument());
    expect(sent(route)).toHaveLength(1);
  });
});
