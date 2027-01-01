// LỊCH SỬ THAY ĐỔI
// 2026-12-31: menu có thêm mục Câu sai
// 2026-12-30: Admin có thêm mục Hình ảnh
// 2026-12-29: mỗi khóa một thẻ có mô tả; tìm khóa không cần gõ dấu; /manage chuyển sang danh sách khóa
// 2026-12-29: trang khóa học có danh sách chương và bài của chương đang chọn; danh sách khóa mỗi khóa một dòng; link không chứa nút
// 2026-12-29: lần làm của người học là cả trang, mở thì lên đầu, về thì đúng chỗ cũ
// 2026-12-29: menu của người đã đăng nhập là cột bên trái, mục Quản lý; lớp ở /learners; nút Đăng xuất và logo có cả ở đầu trang điện thoại lẫn cột menu trái
// 2026-12-28: nút "Làm quiz" mở trang làm quiz
// 2026-12-28: tạo file, mục lục, cụm chuyển bài, trang khóa học, trang chủ khi đăng nhập, menu, vị trí cuộn

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { localDay } from '@/lib/utils';
import { fakeApi, type FakeRequest } from '@/test/fakeApi';
import type { CourseDetail, LessonDetail, LessonSummary, User } from '@/types/api';

let testNumber = 0;
const uid = (name: string) => `${name}-${testNumber}`;

const person = (role: User['role'] = 'Learner', id = uid('u')): User => ({
  id, email: `${id}@example.test`, displayName: 'Moi', role, createdAt: '2026-01-01T00:00:00Z',
});

const lessonRow = (n: number, extra: Partial<LessonSummary> = {}): LessonSummary => ({
  id: uid(`l${n}`), chapterId: 'ch', title: `Bài số ${n}`, orderIndex: n, isCompleted: false, isLocked: false, ...extra,
});

/** Two chapters with lessons 1, 2 and 3, 4. The first `done` lessons are completed. */
function course(done = 1, extra: Partial<CourseDetail> = {}, name = 'khoa'): CourseDetail {
  const rows = [1, 2, 3, 4].map((n) => lessonRow(n, { isCompleted: n <= done, isLocked: Boolean(extra.sequentialLock) && n > done + 1 }));
  const chapter = (n: number, lessons: LessonSummary[]) => ({ id: `ch-${n}`, courseId: uid(name), title: `Chương số ${n}`, orderIndex: n, lessons });
  return {
    id: uid(name), ownerId: 'someone', ownerName: 'Miz', slug: uid(name), title: `Tên ${name}`, description: 'Mô tả', level: 'Beginner',
    languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Published', orderIndex: 1, chapterCount: 2, lessonCount: 4,
    completedLessons: done, progressPercent: done * 25, isEnrolled: true, sequentialLock: false,
    chapters: [chapter(1, rows.slice(0, 2)), chapter(2, rows.slice(2))],
    ...extra,
  };
}

const lesson = (n: number, extra: Partial<LessonDetail> = {}): LessonDetail => ({
  id: uid(`l${n}`), chapterId: 'ch', courseId: uid('khoa'), courseSlug: uid('khoa'), courseTitle: 'Tên khoa', chapterTitle: 'Chương', title: `Bài số ${n}`,
  contentMarkdown: `Nội dung ${n}`, orderIndex: n, quiz: null, language: null, words: [], isCompleted: false, lessonPosition: n, totalCourseLessons: 4,
  prevLessonId: n > 1 ? uid(`l${n - 1}`) : null, prevLessonTitle: n > 1 ? `Bài số ${n - 1}` : null,
  nextLessonId: n < 4 ? uid(`l${n + 1}`) : null, nextLessonTitle: n < 4 ? `Bài số ${n + 1}` : null, ...extra,
});

const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
/** Not a 5xx: those are tried once more after a second. */
const failure = problem(429, 'Quá nhiều yêu cầu.');

type Routes = Record<string, unknown>;

/** `courses` are listed and can be opened; lessons 1 to 4 belong to the course "khoa". */
function openApp(path: string, { user = person(), courses = [course()], routes = {} }: { user?: User | null; courses?: CourseDetail[]; routes?: Routes } = {}) {
  setStoredToken(user && 'jwt');
  const calls: FakeRequest[] = fakeApi({
    'GET /api/auth/me': user,
    'GET /api/courses': courses,
    ...Object.fromEntries(courses.map((c) => [`GET /api/courses/${c.slug}`, c])),
    ...Object.fromEntries([1, 2, 3, 4].map((n) => [`GET /api/lessons/${uid(`l${n}`)}`, lesson(n)])),
    'GET /api/word-lists': [],
    'GET /api/review-cards/courses': [],
    'GET /api/users/me/profile': { user, enrolledCourses: [] },
    'GET /api/manage/courses': [],
    ...routes,
  });
  window.history.pushState({}, '', path);
  render(<App />);
  return { calls, actor: userEvent.setup() };
}

const lessonPath = (n: number) => `/lessons/${uid(`l${n}`)}`;
const coursePath = () => `/courses/${uid('khoa')}`;
const posts = (calls: FakeRequest[]) => calls.filter((c) => c.method === 'POST').map((c) => c.path);
const lastCourse = (user: User) => localStorage.getItem(`llm_last_course_${user.id}`);
const chapter = (n: number) => screen.getByRole('heading', { name: `Chương số ${n}` }).closest('details')!;
const heading = (n: number) => screen.findByRole('heading', { level: 1, name: `Bài số ${n}` });
const region = (name: string) => within(screen.getByRole('navigation', { name }));

beforeEach(() => {
  testNumber += 1;
  // jsdom gives nothing a size, and the focus trap of a dialog skips what has none.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  // App keeps one query cache for the whole file; the end of a session empties it. On a page that loads no courses, or
  // they would be loaded again at once, for the next test to see.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Outline of a lesson', () => {
  it('opens only the chapter of the lesson, counts what is done, and says why a lesson is locked', async () => {
    openApp(lessonPath(2), { courses: [course(1, { sequentialLock: true })] });
    await heading(2);
    await screen.findByText('Đã học 1/4 bài');

    expect(chapter(1)).toHaveAttribute('open');
    expect(chapter(2)).not.toHaveAttribute('open');
    expect(within(chapter(1)).getByText('1/2 bài')).toBeInTheDocument();
    expect(within(chapter(2)).getByText('0/2 bài')).toBeInTheDocument();

    expect(within(chapter(1)).getByRole('link', { name: /^Bài số 1\s*\(đã xong\)$/ })).toHaveAttribute('href', lessonPath(1));
    expect(within(chapter(1)).getByRole('link', { name: 'Bài số 2' })).toHaveAttribute('aria-current', 'page');
    expect(within(chapter(2)).queryByRole('link')).not.toBeInTheDocument();
    expect(within(chapter(2)).getAllByText('Xong bài trước để mở')).toHaveLength(2);
  });

  it('opens from the bottom bar as a dialog that keeps the focus, and gives it back on Escape', async () => {
    const { actor } = openApp(lessonPath(1));
    await heading(1);
    await screen.findByText('Đã học 1/4 bài');
    const button = screen.getByRole('button', { name: 'Mục lục' });

    await actor.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Mục lục khóa học' });
    expect(dialog).toHaveFocus();
    // Backwards from the first stop to the last one that can be seen: the closed chapter, not a lesson inside it.
    await actor.tab();
    expect(within(dialog).getByRole('button', { name: 'Đóng hộp thoại' })).toHaveFocus();
    await actor.tab({ shift: true });
    expect(document.activeElement?.tagName).toBe('SUMMARY');
    expect(document.activeElement).toHaveTextContent('Chương số 2');
    await actor.tab();
    expect(within(dialog).getByRole('button', { name: 'Đóng hộp thoại' })).toHaveFocus();

    await actor.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('closes when a lesson is picked or the area around it is clicked', async () => {
    const { actor } = openApp(lessonPath(1));
    await heading(1);
    await screen.findByText('Đã học 1/4 bài');

    await actor.click(screen.getByRole('button', { name: 'Mục lục' }));
    await actor.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Mục lục' }));
    await actor.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Bài số 2' }));
    expect(await heading(2)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers to load it again when that failed, and the lesson still works', async () => {
    openApp(lessonPath(1), { routes: { [`GET /api/courses/${uid('khoa')}`]: failure } });
    await heading(1);
    expect(await screen.findByRole('alert')).toHaveTextContent('Quá nhiều yêu cầu.');
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(screen.getByText('Nội dung 1')).toBeInTheDocument();
  });
});

describe('Buttons at the end of a lesson', () => {
  const bar = () => region('Chuyển bài');

  it('marks the lesson as done and goes on', async () => {
    const { calls, actor } = openApp(lessonPath(1), { routes: { [`POST /api${lessonPath(1)}/complete`]: { completed: true } } });
    await heading(1);
    expect(bar().getByRole('button', { name: 'Trước' })).toBeDisabled();
    await actor.click(bar().getByRole('button', { name: /^Đã học, bài sau/ }));
    expect(await heading(2)).toBeInTheDocument();
    expect(posts(calls)).toEqual([`/api${lessonPath(1)}/complete`]);
    expect(bar().getByRole('link', { name: /^Trước/ })).toHaveAttribute('href', lessonPath(1));
  });

  it('only links on when the lesson is done already', async () => {
    openApp(lessonPath(1), { routes: { [`GET /api${lessonPath(1)}`]: lesson(1, { isCompleted: true }) } });
    await heading(1);
    expect(bar().getByRole('link', { name: /^Bài sau/ })).toHaveAttribute('href', lessonPath(2));
  });

  it('ends at the course after the last lesson', async () => {
    const { calls, actor } = openApp(lessonPath(4), { routes: { [`POST /api${lessonPath(4)}/complete`]: { completed: true } } });
    await heading(4);
    await actor.click(bar().getByRole('button', { name: 'Hoàn thành khóa' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tên khoa' })).toBeInTheDocument();
    expect(posts(calls)).toEqual([`/api${lessonPath(4)}/complete`]);
  });

  it('leads back to the course from a last lesson that is done', async () => {
    openApp(lessonPath(4), { routes: { [`GET /api${lessonPath(4)}`]: lesson(4, { isCompleted: true }) } });
    await heading(4);
    expect(bar().getByRole('link', { name: 'Về khóa học' })).toHaveAttribute('href', coursePath());
  });

  it('leads to the quiz while it is not passed', async () => {
    const quiz = { questionCount: 1, passPercent: 80, bestScorePercent: null };
    const { calls, actor } = openApp(lessonPath(1), { routes: { [`GET /api${lessonPath(1)}`]: lesson(1, { quiz }) } });
    await heading(1);
    await actor.click(bar().getByRole('link', { name: 'Làm quiz' }));
    expect(window.location.pathname).toBe(`${lessonPath(1)}/quiz`);
    expect(posts(calls)).toEqual([]);
  });

  it('shows next to the button why the lesson could not be marked as done, and stays', async () => {
    const { actor } = openApp(lessonPath(1), { routes: { [`POST /api${lessonPath(1)}/complete`]: failure } });
    await heading(1);
    await actor.click(bar().getByRole('button', { name: /^Đã học, bài sau/ }));
    const message = await screen.findByText('Quá nhiều yêu cầu.');
    expect(screen.getByRole('navigation', { name: 'Chuyển bài' }).parentElement).toContainElement(message);
    expect(window.location.pathname).toBe(lessonPath(1));
    expect(bar().getByRole('button', { name: /^Đã học, bài sau/ })).toBeEnabled();
  });

  it('does not pull the learner away when the answer comes after they went somewhere else', async () => {
    let answer = (_: unknown) => {};
    const { actor } = openApp(lessonPath(1), {
      routes: { [`POST /api${lessonPath(1)}/complete`]: () => new Promise((resolve) => (answer = resolve)) },
    });
    await heading(1);
    await actor.click(bar().getByRole('button', { name: /^Đã học, bài sau/ }));
    await actor.click(screen.getByRole('link', { name: 'Tên khoa' }));
    await screen.findByRole('heading', { level: 1, name: 'Tên khoa' });

    await act(async () => answer({ completed: true }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(window.location.pathname).toBe(coursePath());
  });
});

describe('Course page', () => {
  const pane = (name: string) => screen.getByRole('region', { name });
  const lessons = () => within(pane('Bài học của chương'));
  const shownChapter = () => lessons().getByRole('heading', { level: 2 }).textContent;
  /** Of the list, with what they say about each chapter. */
  const chapters = () => within(pane('Các chương')).getAllByRole('link').map((link) => link.textContent!.replace(/\s+/g, ' ').trim());
  const chapterLink = (n: number) => within(pane('Các chương')).getByRole('link', { name: new RegExp(`^Chương số ${n}`) });
  /** Which side a phone shows. */
  const isHidden = (name: string) => pane(name).classList.contains('hidden');

  it('starts with the lesson to go on with, and shows its chapter', async () => {
    openApp(coursePath(), { courses: [course(2)] });
    expect(await screen.findByRole('link', { name: 'Học tiếp: Bài số 3' })).toHaveAttribute('href', lessonPath(3));
    expect(chapters()).toEqual(['Chương số 1 2/2 bàiĐã xong', 'Chương số 2 0/2 bài · Đang học']);
    expect(chapterLink(2)).toHaveAttribute('aria-current', 'true');
    expect(shownChapter()).toBe('Chương số 2');
    expect(lessons().getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Bài số 3Đang học', 'Bài số 4']);
    expect(lessons().getByRole('link', { name: /^Bài số 3\s*Đang học$/ })).toHaveAttribute('href', lessonPath(3));
    // A phone starts with the list.
    expect([isHidden('Các chương'), isHidden('Bài học của chương')]).toEqual([false, true]);
  });

  it('keeps the chosen chapter in the address, and Back returns to the list', async () => {
    const { actor } = openApp(coursePath(), { courses: [course(2)] });
    await screen.findByRole('link', { name: 'Học tiếp: Bài số 3' });
    await actor.click(chapterLink(1));
    expect(window.location.search).toBe('?chapter=ch-1');
    expect(shownChapter()).toBe('Chương số 1');
    expect(chapterLink(1)).toHaveAttribute('aria-current', 'true');
    expect(chapterLink(2)).not.toHaveAttribute('aria-current');
    expect(lessons().getByRole('link', { name: /^Bài số 1\s*\(đã xong\)$/ })).toHaveAttribute('href', lessonPath(1));
    expect([isHidden('Các chương'), isHidden('Bài học của chương')]).toEqual([true, false]);
    // Always in reach, whatever is open below.
    expect(screen.getByRole('link', { name: 'Học tiếp: Bài số 3' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Các chương' })).toHaveAttribute('href', coursePath());

    act(() => window.history.back());
    await waitFor(() => expect(shownChapter()).toBe('Chương số 2'));
    expect(isHidden('Các chương')).toBe(false);
  });

  it('opens a link to a chapter, and says when that is gone while the list still works', async () => {
    const { actor } = openApp(`${coursePath()}?chapter=gone`);
    expect(await screen.findByText(/Không tìm thấy chương này/)).toBeInTheDocument();
    await actor.click(chapterLink(2));
    expect(shownChapter()).toBe('Chương số 2');
  });

  it('says why lessons are locked in a course that goes in order', async () => {
    const { actor } = openApp(coursePath(), { courses: [course(0, { sequentialLock: true })] });
    expect(await screen.findByRole('link', { name: 'Bắt đầu học: Bài số 1' })).toBeInTheDocument();
    expect(screen.getByText('Mở khóa tuần tự')).toBeInTheDocument();
    expect(screen.getAllByText('Xong bài trước để mở')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /Bài số 2/ })).not.toBeInTheDocument();
    await actor.click(chapterLink(2));
    expect(screen.getAllByText('Xong bài trước để mở')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /Bài số [234]/ })).not.toBeInTheDocument();
  });

  it.each([
    ['a guest', null, 'Đăng nhập để học', 'Đăng nhập để đăng ký học'],
    ['a user who is not enrolled', 'Learner', 'Cần đăng ký', 'Đăng ký khóa học'],
  ] as const)('shows %s every chapter without any link to a lesson', async (_, role, reason, action) => {
    const { actor } = openApp(coursePath(), { user: role && person(role), courses: [course(0, { isEnrolled: false })] });
    expect(await screen.findByRole('button', { name: action })).toBeInTheDocument();
    expect(shownChapter()).toBe('Chương số 1');
    await waitFor(() => expect(screen.getAllByText(reason)).toHaveLength(2));
    expect(chapters()).toEqual(['Chương số 1 2 bài', 'Chương số 2 2 bài']);
    // They still have to decide: the description is open.
    expect(screen.getByText('Mô tả').closest('details')).toHaveAttribute('open');
    await actor.click(chapterLink(2));
    expect(screen.getAllByText(reason)).toHaveLength(2);
    expect(document.querySelector('a[href^="/lessons/"]')).toBeNull();
  });

  it('returns a guest to the same chapter after the login', async () => {
    const user = person();
    const { actor } = openApp(`${coursePath()}?chapter=ch-2`, {
      user: null, courses: [course(0, { isEnrolled: false })], routes: { 'POST /api/auth/login': { accessToken: 'jwt', user } },
    });
    await actor.click(await screen.findByRole('button', { name: 'Đăng nhập để đăng ký học' }));
    await actor.type(await screen.findByPlaceholderText('ban@example.com'), 'moi@example.test');
    await actor.type(screen.getByPlaceholderText('••••••••'), 'secret');
    await actor.click(within(screen.getByRole('main')).getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('button', { name: 'Đăng ký khóa học' })).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(`${coursePath()}?chapter=ch-2`);
  });

  it('lets the owner of a private draft in without enrolling, and keeps both labels', async () => {
    const user = person('Author');
    openApp(coursePath(), { user, courses: [course(0, { isEnrolled: false, ownerId: user.id, status: 'Draft', visibility: 'Private' })] });
    expect(await screen.findByRole('link', { name: 'Bắt đầu học: Bài số 1' })).toBeInTheDocument();
    expect(screen.getByText(/Bản nháp/)).toBeInTheDocument();
    expect(screen.getByText('Riêng tư')).toBeInTheDocument();
  });

  it('offers the first lesson again once everything is done', async () => {
    openApp(coursePath(), { courses: [course(4)] });
    expect(await screen.findByRole('link', { name: 'Ôn tập lại từ bài đầu' })).toHaveAttribute('href', lessonPath(1));
    expect(screen.getByText('Đã hoàn thành 100% khóa học!')).toBeInTheDocument();
    expect(screen.queryByText(/Đang học/)).not.toBeInTheDocument();
    expect(shownChapter()).toBe('Chương số 1');
    expect(screen.getByText('Mô tả').closest('details')).not.toHaveAttribute('open');
  });

  it('says so when there is no chapter, or no lesson in one', async () => {
    const { calls } = openApp(coursePath(), { courses: [course(0, { chapters: [], lessonCount: 0, chapterCount: 0, description: '' })] });
    expect(await screen.findByText('Khóa học đang cập nhật bài giảng')).toBeInTheDocument();
    expect(screen.getByText('Khóa này chưa có chương nào.')).toBeInTheDocument();
    expect(screen.queryByText('Giới thiệu khóa học')).not.toBeInTheDocument();
    expect(calls.filter((c) => c.path.startsWith('/api/lessons'))).toEqual([]);
  });

  it('shows an empty chapter as empty', async () => {
    const [first, second] = course().chapters;
    openApp(`${coursePath()}?chapter=ch-2`, { courses: [course(1, { chapters: [first, { ...second, lessons: [] }] })] });
    expect(await screen.findByText('Chương này chưa có bài học nào.')).toBeInTheDocument();
    expect(chapters()[1]).toBe('Chương số 2 0 bài');
  });
});

describe('List of courses', () => {
  const rows = () => within(screen.getByRole('main')).getAllByRole('listitem');

  it('has one card and one way in for each course', async () => {
    openApp('/courses', {
      courses: [
        course(1, { track: 'HSK' }),
        course(4, { title: 'Đã xong', visibility: 'Private', description: ' ' }, 'b'),
        course(0, { title: 'Chưa vào', isEnrolled: false, level: 'Advanced' }, 'c'),
      ],
    });
    await screen.findByRole('heading', { level: 2, name: 'Tên khoa' });
    expect(rows().map((row) => row.textContent!.replace(/\s+/g, ' '))).toEqual([
      'Cơ bảnTiếng TrungHSKTên khoa2 chương · 4 bàiMô tảĐã học 1/4 bài25%Học tiếp: Tên khoa',
      'Cơ bảnTiếng Trung Riêng tưĐã xong2 chương · 4 bàiĐã học xong100%Xem lại: Đã xong',
      'Nâng caoTiếng TrungChưa vào2 chương · 4 bàiMô tảĐã học 0/4 bài0%Xem khóa học: Chưa vào',
    ]);
    expect(rows().map((row) => within(row).getAllByRole('link').map((link) => link.getAttribute('href')))).toEqual(
      ['khoa', 'b', 'c'].map((name) => [`/courses/${uid(name)}`])
    );
  });

  it('can be searched and narrowed down to a level', async () => {
    const { actor } = openApp('/courses', { courses: [course(1), course(0, { title: 'Khóa cao', level: 'Advanced' }, 'b')] });
    await screen.findByRole('heading', { level: 2, name: 'Tên khoa' });
    await actor.type(screen.getByRole('textbox', { name: 'Tìm khóa học' }), 'CAO');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Khóa cao');
    await actor.selectOptions(screen.getByRole('combobox', { name: 'Cấp độ' }), 'Cơ bản');
    expect(screen.getByText(/Không tìm thấy khóa học đã xuất bản nào/)).toBeInTheDocument();
    await actor.clear(screen.getByRole('textbox', { name: 'Tìm khóa học' }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Tên khoa');
  });

  it.each(['tieng duc', 'TIẾNG ĐỨC', ' Đức '])('finds a course by "%s", whatever the case and the accents', async (typed) => {
    const { actor } = openApp('/courses', { courses: [course(1), course(0, { title: 'Tiếng Đức' }, 'b')] });
    await screen.findByRole('heading', { level: 2, name: 'Tên khoa' });
    await actor.type(screen.getByRole('textbox', { name: 'Tìm khóa học' }), typed);
    expect(rows().map((row) => within(row).getByRole('heading').textContent)).toEqual(['Tiếng Đức']);
  });
});

it.each([
  ['the introduction', '/', /Học theo lộ trình/],
  ['a missing page', '/khong-co', /Trang không tồn tại/],
  ['a course that failed', '/courses/hong', /Không mở được khóa học/],
])('has one stop for the Tab key on each link that looks like a button: %s', async (_, path, text) => {
  openApp(path, { user: null, routes: { 'GET /api/courses/hong': failure } });
  await screen.findByText(text);
  await waitFor(() => expect(screen.queryByText(/^Đang tải/)).not.toBeInTheDocument());
  expect(document.querySelectorAll('a button, button a')).toHaveLength(0);
  expect(document.querySelectorAll('main a').length).toBeGreaterThan(0);
});

describe('Home page of a logged in user', () => {
  const list = (name: string, dueCount: number) => ({
    id: name, code: name, languageCode: 'zh', languageName: 'Tiếng Trung', name, description: '', wordCount: 9, startedCount: 5, dueCount,
  });
  const reviewCourse = (title: string, dueCount: number) => ({ courseId: title, title, languageName: 'Tiếng Trung', startedCount: 5, dueCount });
  const reviewCard = async () => within((await screen.findByRole('heading', { name: 'Ôn tập hôm nay' })).parentElement!);
  const continueLink = () => screen.findByRole('link', { name: 'Học tiếp' });

  it('goes on with the first enrolled course that is not finished, and lists the others', async () => {
    const courses = [
      course(0, { isEnrolled: false, title: 'Chưa đăng ký' }, 'a'),
      course(4, { title: 'Đã xong' }, 'b'),
      course(2),
      course(1, { title: 'Khóa sau' }, 'c'),
    ];
    openApp('/', { courses });
    expect(await continueLink()).toHaveAttribute('href', lessonPath(3));
    expect(screen.getByText('Bài số 3')).toBeInTheDocument();
    expect(screen.getByText('Chương số 2 · Bài 3/4')).toBeInTheDocument();
    expect(screen.getByText('Đã học 2/4 bài')).toBeInTheDocument();

    const others = within(screen.getByRole('region', { name: 'Khóa khác của bạn' }));
    expect(others.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Đã xong', 'Khóa sau']);
    expect(others.getByText('Đã học xong')).toBeInTheDocument();
    expect(screen.queryByText('Chưa đăng ký')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Danh sách khóa học' })).toHaveAttribute('href', '/courses');
    expect(screen.getByRole('link', { name: 'Nhập mã mời' })).toHaveAttribute('href', '/join');
  });

  it('goes on with the course of the lesson opened last, also for its owner who never enrolled', async () => {
    const user = person('Author');
    const courses = [course(1, { title: 'Khóa đầu' }, 'a'), course(1, { isEnrolled: false, ownerId: user.id })];
    const { actor } = openApp(lessonPath(2), { user, courses });
    await heading(2);
    expect(lastCourse(user)).toBe(uid('khoa'));

    await actor.click(screen.getAllByRole('link', { name: 'LLMoon' })[0]);
    expect(await continueLink()).toHaveAttribute('href', lessonPath(2));
    expect(screen.getByRole('heading', { level: 2, name: 'Tên khoa' })).toBeInTheDocument();
  });

  it.each([
    ['is finished', () => course(4)],
    ['can no longer be opened', () => course(1, { isEnrolled: false })],
    ['is gone', () => null],
  ])('falls back to an enrolled course when the last one %s', async (_, last) => {
    const user = person();
    localStorage.setItem(`llm_last_course_${user.id}`, uid('khoa'));
    const lastOne = last();
    openApp('/', { user, courses: [...(lastOne ? [lastOne] : []), course(1, { title: 'Khóa khác' }, 'a')] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Khóa khác' })).toBeInTheDocument();
  });

  it('does not use what another user opened last', async () => {
    localStorage.setItem('llm_last_course_someone-else', uid('khoa'));
    openApp('/', { courses: [course(1, { title: 'Khóa đầu' }, 'a'), course(1)] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Khóa đầu' })).toBeInTheDocument();
  });

  it('does not remember a lesson that cannot be opened', async () => {
    const user = person();
    openApp(lessonPath(1), { user, routes: { [`GET /api${lessonPath(1)}`]: problem(403, 'Bài đang khóa.') } });
    await screen.findByText('Bài đang khóa.');
    expect(lastCourse(user)).toBeNull();
  });

  it('works when the browser blocks localStorage', async () => {
    const blocked = () => {
      throw new DOMException('Access is denied.', 'SecurityError');
    };
    const { actor } = openApp(lessonPath(1));
    await heading(1);
    vi.spyOn(localStorage, 'getItem').mockImplementation(blocked);
    vi.spyOn(localStorage, 'setItem').mockImplementation(blocked);
    await actor.click(screen.getAllByRole('link', { name: 'LLMoon' })[0]);
    expect(await continueLink()).toBeInTheDocument();
  });

  it('congratulates when every enrolled course is finished', async () => {
    openApp('/', { courses: [course(4), course(0, { isEnrolled: false }, 'a')] });
    expect(await screen.findByText('Bạn đã học xong mọi khóa đã đăng ký!')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Học tiếp' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Khám phá khóa học' })).toHaveAttribute('href', '/courses');
  });

  it('invites someone without a course to choose one', async () => {
    openApp('/', { courses: [course(0, { isEnrolled: false })] });
    expect(await screen.findByText('Bạn chưa vào khóa học nào')).toBeInTheDocument();
    expect(screen.queryByText(/Lộ trình khóa học nổi bật/)).not.toBeInTheDocument();
  });

  it('adds up the cards due until the end of the local day', async () => {
    const { calls } = openApp('/', {
      routes: {
        'GET /api/word-lists': [list('HSK 1', 12), list('HSK 2', 0)],
        'GET /api/review-cards/courses': [reviewCourse('Từ của khóa', 5)],
      },
    });
    const card = await reviewCard();
    expect(await card.findByText('17 thẻ')).toBeInTheDocument();
    expect(card.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['HSK 112 thẻ', 'Từ của khóa5 thẻ']);
    expect(card.getByRole('link', { name: 'Ôn ngay' })).toHaveAttribute('href', '/review');
    expect(calls.filter((c) => c.path === '/api/word-lists')).toHaveLength(1);
    const dayEnd = encodeURIComponent(localDay(new Date()).end.toISOString());
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((url) => url.includes('dueBefore'));
    expect(urls).toHaveLength(2);
    urls.forEach((url) => expect(url).toContain(`dueBefore=${dayEnd}`));
  });

  it('says so when nothing is due', async () => {
    openApp('/', { routes: { 'GET /api/word-lists': [list('HSK 1', 0)] } });
    expect(await (await reviewCard()).findByText('Hôm nay không có thẻ nào đến hạn.')).toBeInTheDocument();
  });

  it('shows no total when one source fails, and keeps the rest of the page', async () => {
    openApp('/', { routes: { 'GET /api/word-lists': failure, 'GET /api/review-cards/courses': [reviewCourse('Từ của khóa', 5)] } });
    const card = await reviewCard();
    expect(await card.findByRole('alert')).toHaveTextContent('Quá nhiều yêu cầu.');
    expect(card.getAllByText('5 thẻ')).toHaveLength(1);
    expect(card.getByRole('listitem')).toHaveTextContent('Từ của khóa');
    expect(await continueLink()).toBeInTheDocument();
  });

  it('counts only the word lists with an API that has no course words yet', async () => {
    openApp('/', { routes: { 'GET /api/word-lists': [list('HSK 1', 3)], 'GET /api/review-cards/courses': problem(404, 'Không có.') } });
    const card = await reviewCard();
    await waitFor(() => expect(card.getAllByText('3 thẻ')).toHaveLength(2));
    expect(card.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the reviews when the courses fail', async () => {
    openApp('/', { routes: { 'GET /api/courses': failure, 'GET /api/word-lists': [list('HSK 1', 3)] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Quá nhiều yêu cầu.');
    expect(await (await reviewCard()).findAllByText('3 thẻ')).toHaveLength(2);
    expect(screen.queryByText(/Bạn chưa vào khóa học nào/)).not.toBeInTheDocument();
  });

  it('still leads to the course when its next lesson cannot be loaded', async () => {
    openApp('/', { routes: { [`GET /api/courses/${uid('khoa')}`]: failure } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở khóa học' })).toHaveAttribute('href', coursePath());
    expect(screen.getByText('Đã học 1/4 bài')).toBeInTheDocument();
  });

  it('does not show the introduction while the session is being checked, but does to a guest', async () => {
    let answer = (_: unknown) => {};
    const user = person();
    openApp('/', { user, routes: { 'GET /api/auth/me': () => new Promise((resolve) => (answer = resolve)) } });
    expect(await screen.findByText('Đang tải trang chủ...')).toBeInTheDocument();
    expect(screen.queryByText(/Học theo lộ trình/)).not.toBeInTheDocument();
    await act(async () => answer(user));
    expect(await screen.findByRole('heading', { name: 'Chào Moi' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByTitle('Đăng xuất')[0]);
    fireEvent.click(await screen.findByRole('link', { name: 'LLMoon' }));
    expect(await screen.findByText(/Học theo lộ trình/)).toBeInTheDocument();
  });
});

describe('Menu', () => {
  const links = (name: string) => region(name).getAllByRole('link').map((link) => link.getAttribute('href'));

  it.each([
    ['Learner', ['/', '/courses', '/review', '/mistakes']],
    ['Author', ['/', '/courses', '/review', '/mistakes', '/manage']],
    ['Admin', ['/', '/courses', '/review', '/mistakes', '/manage', '/admin/users', '/admin/images']],
  ] as const)('shows a %s their pages in the side menu, and five in the bottom bar', async (role, expected) => {
    openApp('/profile', { user: person(role) });
    await screen.findAllByTitle('Đăng xuất');
    expect(links('Menu chính')).toEqual(expected);
    expect(links('Các trang chính')).toEqual(['/', '/courses', '/review', '/mistakes', '/profile']);
    expect(region('Các trang chính').getByRole('link', { name: 'Hồ sơ' })).toHaveAttribute('aria-current', 'page');
    expect(region('Các trang chính').getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
  });

  it('has no bottom bar for a guest', async () => {
    openApp('/courses', { user: null });
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(links('Menu chính')).toEqual(['/', '/courses']);
    expect(screen.queryByRole('navigation', { name: 'Các trang chính' })).not.toBeInTheDocument();
  });

  it('leaves the bottom of a lesson to the lesson; everything is still behind the menu button', async () => {
    const { actor } = openApp(lessonPath(1), { user: person('Admin') });
    await heading(1);
    expect(screen.queryByRole('navigation', { name: 'Các trang chính' })).not.toBeInTheDocument();
    expect(screen.getAllByTitle('Đăng xuất')[0]).toBeInTheDocument();
    expect(screen.getAllByTitle(/Chuyển sang giao diện/)).toHaveLength(2);

    await actor.click(screen.getByRole('button', { name: 'Mở menu điều hướng' }));
    expect(links('Tất cả các mục')).toEqual(['/', '/courses', '/review', '/mistakes', '/manage', '/admin/users', '/admin/images', '/profile']);
    await actor.click(region('Tất cả các mục').getByRole('link', { name: 'Quản lý' }));
    await waitFor(() => expect(window.location.pathname).toBe('/manage/courses'));
    expect(screen.queryByRole('navigation', { name: 'Tất cả các mục' })).not.toBeInTheDocument();
  });

  it('keeps the height of the bottom bar in a CSS variable while it sticks', async () => {
    const observed = new Map<Element, () => void>();
    vi.stubGlobal('ResizeObserver', class {
      private targets: Element[] = [];
      constructor(private callback: () => void) {}
      observe(element: Element) {
        this.targets.push(element);
        observed.set(element, this.callback);
      }
      disconnect() {
        this.targets.forEach((element) => observed.delete(element));
      }
    });
    const height = () => document.documentElement.style.getPropertyValue('--bottom-bar-height');
    const { actor } = openApp('/courses');
    const bar = (await screen.findByRole('navigation', { name: 'Các trang chính' })).parentElement!;
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ height: 57 } as DOMRect);

    bar.style.position = 'sticky';
    observed.get(bar)!();
    expect(height()).toBe('57px');
    bar.style.position = 'static';
    observed.get(bar)!();
    expect(height()).toBe('0px');

    bar.style.position = 'sticky';
    observed.get(bar)!();
    await actor.click(screen.getAllByTitle('Đăng xuất')[0]);
    await waitFor(() => expect(height()).toBe(''));
  });

  it('does not send the next user to the page of the one who logged out', async () => {
    const next = person('Learner', uid('next'));
    const { actor } = openApp('/manage', { user: person('Author'), routes: { 'POST /api/auth/login': { accessToken: 'jwt-2', user: next } } });
    await actor.click((await screen.findAllByTitle('Đăng xuất'))[0]);
    await actor.type(await screen.findByPlaceholderText('ban@example.com'), 'next@example.test');
    await actor.type(screen.getByPlaceholderText('••••••••'), 'secret');
    await actor.click(within(screen.getByRole('main')).getByRole('button', { name: 'Đăng nhập' }));
    await screen.findAllByTitle('Đăng xuất');
    await waitFor(() => expect(window.location.pathname).toBe('/courses'));
    expect(screen.queryByText(/403/)).not.toBeInTheDocument();
  });
});

describe('Scrolling', () => {
  /** jsdom does not scroll: this only remembers where the page would be. */
  function watchScroll() {
    let y = 0;
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y);
    vi.spyOn(window, 'scrollTo').mockImplementation(((_: number, top: number) => void (y = top)) as typeof window.scrollTo);
    return { y: () => y, scroll: (top: number) => (y = top) };
  }

  it('starts a new page at the top, and Back returns to where it was', async () => {
    const page = watchScroll();
    const { actor } = openApp(coursePath());
    await screen.findByRole('link', { name: 'Học tiếp: Bài số 2' });
    page.scroll(640);
    await actor.click(screen.getByRole('link', { name: 'Học tiếp: Bài số 2' }));
    await heading(2);
    expect(page.y()).toBe(0);

    page.scroll(300);
    act(() => window.history.back());
    await screen.findByRole('link', { name: 'Học tiếp: Bài số 2' });
    await waitFor(() => expect(page.y()).toBe(640));
  });

  it('stays in place when only the sort order of a class changes', async () => {
    const page = watchScroll();
    const learner = (name: string) => ({
      userId: name, displayName: name, email: `${name}@example.test`, enrolledAt: '2026-12-01T00:00:00Z',
      completedLessons: 0, totalLessons: 4, progressPercent: 0, lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0,
    });
    const { actor } = openApp(`/manage/courses/${uid('khoa')}/learners`, {
      user: person('Admin'),
      routes: {
        [`GET /api/manage/courses/${uid('khoa')}`]: course(),
        [`GET /api/manage/courses/${uid('khoa')}/learners`]: { total: 2, learners: [learner('An'), learner('Bình')] },
      },
    });
    const select = await screen.findByRole('combobox', { name: 'Sắp xếp' });
    page.scroll(500);
    await actor.selectOptions(select, 'Tên');
    await waitFor(() => expect(window.location.search).toBe('?sort=name'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(page.y()).toBe(500);
  });

  it('returns to the same place when an attempt of a learner is opened and closed', async () => {
    const page = watchScroll();
    const attempt = {
      id: 'a-1', lessonId: 'l', lessonTitle: 'Bài thi', submittedAt: '2026-12-20T08:00:00Z',
      correctCount: 1, totalCount: 1, scorePercent: 100, passed: true, isLatest: true,
    };
    const api = `/api/manage/courses/${uid('khoa')}/learners/an`;
    const { actor } = openApp(`/manage/courses/${uid('khoa')}/learners/an`, {
      user: person('Admin'),
      routes: {
        [`GET /api/manage/courses/${uid('khoa')}`]: course(),
        [`GET ${api}`]: {
          courseTitle: 'Tên khoa', language: null, lessons: [], weakTotal: 0, weakWords: [], attemptTotal: 1, recentAttempts: [attempt],
          learner: { userId: 'an', displayName: 'An', email: 'an@example.test', enrolledAt: '2026-12-01T00:00:00Z', completedLessons: 0, totalLessons: 0, progressPercent: 0, lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0 },
        },
        [`GET ${api}/attempts/a-1`]: { language: null, attempt, answers: [] },
      },
    });
    const link = await screen.findByRole('link', { name: /^Bài thi/ });
    page.scroll(700);
    await actor.click(link);
    await screen.findByText('Lần làm này không có câu nào.');
    // A page of its own now, which starts at its top.
    await waitFor(() => expect(page.y()).toBe(0));
    await actor.click(screen.getByRole('link', { name: 'Về trang của người học' }));
    await screen.findByRole('link', { name: /^Bài thi/ });
    await waitFor(() => expect(page.y()).toBe(700));
  });

  it('scrolls to a footnote and back up to the text, although the page stays the same', async () => {
    const page = watchScroll();
    const scrolledTo: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolledTo.push(this.id);
    };
    const { actor } = openApp(lessonPath(1), {
      routes: { [`GET /api/lessons/${uid('l1')}`]: lesson(1, { contentMarkdown: 'Có chú thích[^1].\n\n[^1]: Ý của chú thích.' }) },
    });
    await heading(1);
    page.scroll(400);
    scrolledTo.length = 0;

    await actor.click(screen.getByRole('link', { name: '1' }));
    await waitFor(() => expect(scrolledTo).toEqual(['user-content-fn-1']));
    expect(window.location.hash).toBe('#user-content-fn-1');
    await actor.click(screen.getByRole('link', { name: /^Back to reference/ }));
    await waitFor(() => expect(scrolledTo).toEqual(['user-content-fn-1', 'user-content-fnref-1']));
    // The same link again, after scrolling away from it.
    page.scroll(400);
    await actor.click(screen.getByRole('link', { name: '1' }));
    await waitFor(() => expect(scrolledTo).toHaveLength(3));
  });
});

it('says in Vietnamese that a page is broken instead of going blank', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  openApp(coursePath(), { courses: [{ ...course(), chapters: null as unknown as [] }] });
  expect(await screen.findByRole('heading', { name: 'Trang này đang gặp lỗi' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
});
