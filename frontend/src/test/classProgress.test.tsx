// LỊCH SỬ THAY ĐỔI
// 2026-12-29: rời trang trước khi xóa cache, để dữ liệu của test này không lọt sang test sau
// 2026-12-29: trang lớp gọi thêm kết quả các quiz, và tải lại chúng sau khi sửa khóa
// 2026-12-29: thêm ca xem câu có bài đọc, lựa chọn, giải thích
// 2026-12-29: vào lớp từ thẻ khóa học
// 2026-12-29: lớp là một bảng; trang một người học có danh sách lớp, người trước / sau, bản đồ bài học; lần làm là cả trang với lưới số câu
// 2026-12-29: lớp là tab Học viên của khóa, ở /learners
// 2026-12-23: thêm ca Back sau khi đóng lần làm, focus vào danh sách câu, tải lại số liệu sau khi sửa khóa
// 2026-12-23: tạo file

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import { formatDateTime } from '@/lib/utils';
import type {
  CourseDetail,
  CourseLearnerProgress,
  CourseLearners,
  CourseWeakWords,
  LearnerAnswer,
  LearnerAttempt,
  LearnerAttemptDetail,
  LearnerProgress,
} from '@/types/api';

const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: 'zh-CN' };

const course: CourseDetail = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Miz', slug: 'hsk', title: 'Khóa HSK', description: '', level: 'Beginner',
  languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Published', orderIndex: 1, chapterCount: 0,
  lessonCount: 2, completedLessons: 0, progressPercent: 0,
  chapters: [['ch-1', 'Chương 1', ['l-1', 'l-2']], ['ch-2', 'Chương 2', ['l-3']]].map(([id, title, lessons]) => ({
    id: id as string, courseId: 'c-1', title: title as string, orderIndex: 1,
    lessons: (lessons as string[]).map((lesson) => ({
      id: lesson, chapterId: id as string, title: `Bài ${lesson.slice(2)}`, orderIndex: 1, isCompleted: false,
    })),
  })),
};

const learner = (displayName: string, extra: Partial<CourseLearnerProgress> = {}): CourseLearnerProgress => ({
  userId: `id-${displayName}`,
  displayName,
  email: `${displayName}@example.test`,
  enrolledAt: '2026-12-01T00:00:00Z',
  completedLessons: 0,
  totalLessons: 2,
  progressPercent: 0,
  lastActivityAt: null,
  weakWordCount: 0,
  weakQuestionCount: 0,
  ...extra,
});

const learners: CourseLearners = {
  total: 3,
  learners: [
    // The same second, written with and without fractions: comparing the texts would put them the wrong way round.
    learner('Bình', { lastActivityAt: '2026-12-20T08:00:00.5Z', progressPercent: 50, completedLessons: 1, weakWordCount: 1 }),
    learner('An', { lastActivityAt: '2026-12-20T08:00:00Z', progressPercent: 100, completedLessons: 2, weakWordCount: 1, weakQuestionCount: 2 }),
    learner('Chi', { progressPercent: 10 }),
  ],
};

const weakWords: CourseWeakWords = {
  language: chinese,
  attemptedLearners: 2,
  total: 2,
  items: [
    { text: '你好', isQuestion: false, weakLearners: 2, attemptedLearners: 3, wrongCount: 7, lessons: [{ id: 'l-1', title: 'Bài 1' }, { id: 'l-2', title: 'Bài 2' }] },
    { text: 'Chọn nghĩa', isQuestion: true, weakLearners: 1, attemptedLearners: 2, wrongCount: 1, lessons: [{ id: 'l-1', title: 'Bài 1' }] },
  ],
};

const attempt = (id: string, extra: Partial<LearnerAttempt> = {}): LearnerAttempt => ({
  id, lessonId: 'l-1', lessonTitle: 'Bài 1', submittedAt: '2026-12-20T08:00:00Z',
  correctCount: 1, totalCount: 4, scorePercent: 25, passed: false, isLatest: true, ...extra,
});

const progress: LearnerProgress = {
  courseTitle: 'Khóa HSK',
  language: chinese,
  learner: learners.learners[1],
  lessons: [
    { lessonId: 'l-1', title: 'Bài 1', chapterTitle: 'Chương 1', isCompleted: true, hasQuiz: true, attemptCount: 3, bestScorePercent: 80, latestScorePercent: 25, latestAttemptAt: '2026-12-20T08:00:00Z', latestAttemptId: 'a-1' },
    { lessonId: 'l-2', title: 'Bài 2', chapterTitle: 'Chương 1', isCompleted: false, hasQuiz: true, attemptCount: 0, bestScorePercent: null, latestScorePercent: null, latestAttemptAt: null, latestAttemptId: null },
    { lessonId: 'l-3', title: 'Bài 3', chapterTitle: 'Chương 2', isCompleted: false, hasQuiz: false, attemptCount: 0, bestScorePercent: null, latestScorePercent: null, latestAttemptAt: null, latestAttemptId: null },
  ],
  weakTotal: 1,
  weakWords: [{ text: '你好', isQuestion: false, wrongCount: 4, lessons: [{ id: 'l-1', title: 'Bài 1' }] }],
  attemptTotal: 23,
  recentAttempts: [attempt('a-1'), attempt('a-0', { submittedAt: '2026-12-19T08:00:00Z', isLatest: false })],
};

const answer = (extra: Partial<LearnerAnswer>): LearnerAnswer => ({
  prompt: 'Nghe và chọn từ đúng.', wordText: null, givenAnswer: 'x', isCorrect: false, questionState: 'Unchanged', currentAnswers: [], ...extra,
});

const detail: LearnerAttemptDetail = {
  language: chinese,
  attempt: attempt('a-1'),
  answers: [
    answer({ wordText: '你好', givenAnswer: '再见', currentAnswers: ['你好'] }),
    answer({ wordText: '谢谢', givenAnswer: ' ', questionState: 'Edited', currentAnswers: ['谢谢', '多谢'] }),
    answer({ prompt: 'Đề cũ', questionState: 'PromptChanged' }),
    answer({ prompt: 'Đề đã xóa', isCorrect: true, questionState: 'Deleted' }),
  ],
};

const API = '/api/manage/courses/c-1';
const CLASS_URL = '/manage/courses/c-1/learners';
const LEARNER_URL = '/manage/courses/c-1/learners/id-An';
const failure = (status: number, message?: string) => () =>
  new Response(JSON.stringify(message ? { detail: message } : {}), { status });

function open(url: string, routes: Record<string, unknown> = {}, role = 'Author') {
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Miz', role, createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/languages': [chinese],
    'GET /api/manage/courses': [course],
    [`GET ${API}`]: course,
    [`GET ${API}/learners`]: learners,
    [`GET ${API}/weak-words`]: weakWords,
    [`GET ${API}/quizzes`]: { learnerCount: 3, quizzes: [], chapters: [] },
    [`GET ${API}/learners/id-An`]: progress,
    [`GET ${API}/learners/id-An/attempts/a-1`]: detail,
    ...routes,
  });
  window.history.pushState({}, '', url);
  render(<App />);
  return { actor: userEvent.setup(), calls };
}

const learnerNames = () =>
  within(screen.getByRole('region', { name: /^Người học/ })).getAllByRole('link').map((link) => link.textContent);
/** Leaves time for a second, unwanted navigation to happen. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
/** The address changes a moment before the page is drawn again: wait for both. */
const attemptClosed = () =>
  waitFor(() => {
    expect(screen.getByRole('heading', { name: 'Bài đã làm' })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });
const closeAttempt = () => fireEvent.click(screen.getByRole('link', { name: 'Về trang của người học' }));
/** The latest attempt of the first lesson, on the map. */
const MAP_LINK = { name: /^Bài 1: Bài 1\./ };
const LIST_LINK = { name: /^Bài 1 .*Gần nhất của bài/ };
const attemptShown = () => screen.findByText(/Đúng 1\/4 câu \(25%\)/);
const refocusWindow = () => act(async () => void window.dispatchEvent(new Event('visibilitychange')));

// jsdom has no layout, and the dialog only moves the focus between visible elements.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Class progress page', () => {
  it('opens from the manage page', async () => {
    const { actor, calls } = open('/manage');
    await actor.click(await screen.findByRole('link', { name: 'Học viên: Khóa HSK' }));

    expect(await screen.findByRole('heading', { name: 'Người học (3)' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(CLASS_URL);
    expect(calls.filter((c) => c.path === `${API}/learners`)).toHaveLength(1);
  });

  it.each([CLASS_URL, LEARNER_URL])('keeps learners out of %s without asking the API', async (url) => {
    const { calls } = open(url, {}, 'Learner');

    expect(await screen.findByText(/Không có quyền truy cập/)).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/api/manage'))).toBe(false);
  });

  it('lists learners, longest away first, with activity in local time and what they are weak at', async () => {
    open(CLASS_URL);

    expect(await screen.findByRole('heading', { name: 'Người học (3)' })).toBeInTheDocument();
    expect(learnerNames()).toEqual(['Chi', 'An', 'Bình']);
    const table = within(screen.getByRole('table', { name: 'Người học (3)' }));
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Người học', 'Tiến độ', 'Học gần nhất', 'Còn yếu']);
    const rows = table.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Chưa học');
    expect(rows[0]).toHaveTextContent('Không có mục còn yếu');
    expect(rows[1]).toHaveTextContent(formatDateTime('2026-12-20T08:00:00Z'));
    expect(rows[1]).toHaveTextContent('Còn yếu: 1 từ, 2 câu hỏi');
    expect(screen.queryByText(/danh sách bị cắt/)).not.toBeInTheDocument();
  });

  it('sums up who was active in the last 7 days, who was not, and who never started', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T00:00:00Z') });
    const people = [
      learner('An', { lastActivityAt: '2026-12-22T08:00:00Z' }), learner('Bình', { lastActivityAt: '2026-12-16T00:00:00Z' }),
      learner('Chi', { lastActivityAt: '2026-12-15T23:59:59Z' }), learner('Dung'),
    ];
    open(CLASS_URL, { [`GET ${API}/learners`]: { total: 4, learners: people } });
    expect(await screen.findByText(/^Học trong 7 ngày qua/)).toHaveTextContent('Học trong 7 ngày qua: 2 · Nghỉ hơn 7 ngày: 1 · Chưa học: 1');
  });

  it.each([
    ['Còn yếu nhiều nhất', 'weak', ['An', 'Bình', 'Chi']],
    ['Tiến độ thấp nhất', 'progress', ['Chi', 'Bình', 'An']],
    ['Tên', 'name', ['An', 'Bình', 'Chi']],
    ['Lâu không học nhất', 'idle', ['Chi', 'An', 'Bình']],
  ])('sorts by "%s" and keeps it in the address', async (label, key, expected) => {
    const { actor } = open(`${CLASS_URL}?sort=${key === 'weak' ? 'name' : 'weak'}`);
    await actor.selectOptions(await screen.findByRole('combobox', { name: 'Sắp xếp' }), label);

    expect(learnerNames()).toEqual(expected);
    expect(window.location.search).toBe(`?sort=${key}`);
  });

  it('starts with the sort of the address', async () => {
    open(`${CLASS_URL}?sort=progress`);
    expect(await screen.findByRole('combobox', { name: 'Sắp xếp' })).toHaveValue('progress');
    expect(learnerNames()).toEqual(['Chi', 'Bình', 'An']);
  });

  // "toString" exists on every object, so looking the name up is not enough.
  it.each(['abc', 'toString'])('ignores the unknown sort "%s"', async (sort) => {
    open(`${CLASS_URL}?sort=${sort}`);
    expect(await screen.findByRole('combobox', { name: 'Sắp xếp' })).toHaveValue('idle');
    expect(learnerNames()).toEqual(['Chi', 'An', 'Bình']);
  });

  it('says that sorting only covers the learners shown when the list is cut', async () => {
    open(CLASS_URL, { [`GET ${API}/learners`]: { ...learners, total: 501 } });

    expect(await screen.findByText(/Đang hiện 3\/501 người.*"Lâu không học nhất", chỉ đúng trong phần đang hiện/s)).toBeInTheDocument();
  });

  it('lists weak words with lessons, language, and a mark on questions', async () => {
    open(CLASS_URL, { [`GET ${API}/weak-words`]: { ...weakWords, total: 60 } });

    const word = await screen.findByText('你好');
    expect(word).toHaveAttribute('lang', 'zh');
    const rows = within(screen.getByRole('region', { name: 'Từ lớp hay sai' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('2/3 người còn yếu');
    expect(rows[0]).toHaveTextContent('Tổng 7 lượt sai');
    expect(rows[0]).toHaveTextContent('Bài 1 · Bài 2');
    expect(rows[0]).not.toHaveTextContent('Câu hỏi');
    expect(rows[1]).toHaveTextContent('Câu hỏi');
    expect(screen.getByText('Đang hiện 2/60 mục.')).toBeInTheDocument();
  });

  it.each([
    [0, 'Chưa ai làm quiz trong khóa này.'],
    [2, 'Không ai còn yếu từ nào.'],
  ])('tells an empty class from one with nothing weak (%i attempted)', async (attemptedLearners, message) => {
    open(CLASS_URL, {
      [`GET ${API}/learners`]: { total: 0, learners: [] },
      [`GET ${API}/weak-words`]: { language: null, attemptedLearners, total: 0, items: [] },
    });

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(await screen.findByText('Chưa có người học nào đăng ký khóa học này.')).toBeInTheDocument();
  });

  it('shows loading, then an error with a retry that leaves the other part alone', async () => {
    let fail = () => {};
    const answers = [() => new Promise((resolve) => (fail = () => resolve(failure(400, 'Lỗi thử')()))), () => weakWords];
    const { actor } = open(CLASS_URL, { [`GET ${API}/weak-words`]: () => answers.shift()!() });

    expect(await screen.findByText('Đang tải từ lớp hay sai...')).toBeInTheDocument();
    fail();
    expect(await screen.findByText('Lỗi thử')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'An' })).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByText('你好')).toBeInTheDocument();
    expect(screen.queryByText('Lỗi thử')).not.toBeInTheDocument();
  });

  it.each([
    [404, 'Không tìm thấy khóa học.'],
    [403, 'Bạn không có quyền.'],
  ])('shows one error for a course that cannot be opened (%i)', async (status, message) => {
    const error = failure(status, message);
    open(CLASS_URL, { [`GET ${API}`]: error, [`GET ${API}/learners`]: error, [`GET ${API}/weak-words`]: error });

    await screen.findAllByText(message);
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
    expect(screen.getAllByRole('alert').map((e) => e.textContent)).toEqual([message]);
  });

  it('keeps the data on screen when a background refresh fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T00:00:00Z') });
    let isDown = false;
    const orDown = (data: unknown) => () => (isDown ? failure(400, 'Mất kết nối')() : data);
    open(CLASS_URL, { [`GET ${API}/learners`]: orDown(learners), [`GET ${API}/weak-words`]: orDown(weakWords) });
    await screen.findByRole('link', { name: 'An' });
    await screen.findByText('你好');

    isDown = true;
    vi.setSystemTime(new Date('2026-12-23T01:00:00Z'));
    await refocusWindow();

    await waitFor(() => expect(screen.getAllByText(/Chưa cập nhật được.*Mất kết nối/)).toHaveLength(2));
    expect(learnerNames()).toEqual(['Chi', 'An', 'Bình']);
    expect(screen.getByText('你好')).toBeInTheDocument();
  });
});

describe('After the course was changed', () => {
  it('loads the numbers of every tutor page again', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const lesson = { id: 'l-1', title: 'Bài 1', orderIndex: 1, isCompleted: false, isLocked: false };
    const withLesson = { ...course, chapters: [{ id: 'ch-1', title: 'Chương 1', orderIndex: 1, lessons: [lesson] }] };
    const { actor, calls } = open('/manage/courses/c-1', {
      [`GET ${API}`]: withLesson,
      'DELETE /api/manage/lessons/l-1': undefined,
    });
    const paths = [`${API}/learners`, `${API}/weak-words`, `${API}/quizzes`, `${API}/learners/id-An`, `${API}/learners/id-An/attempts/a-1`];
    const loads = () => paths.map((path) => calls.filter((c) => c.path === path).length);
    const visitTutorPages = async () => {
      await actor.click(await screen.findByRole('link', { name: 'Học viên' }));
      await screen.findByText('你好');
      await actor.click(await screen.findByRole('link', { name: 'An' }));
      await actor.click(await screen.findByRole('link', MAP_LINK));
      await attemptShown();
    };
    await visitTutorPages();
    expect(loads()).toEqual([1, 1, 1, 1, 1]);

    closeAttempt();
    await attemptClosed();
    await actor.click(screen.getByRole('link', { name: 'Nội dung' }));
    await actor.click((await screen.findAllByRole('link', { name: 'Bài 1' }))[0]);
    await actor.click(await screen.findByRole('button', { name: 'Thao tác khác với bài' }));
    await actor.click(screen.getByRole('button', { name: 'Xóa bài học' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    await settle();
    await visitTutorPages();

    await waitFor(() => expect(loads()).toEqual([2, 2, 2, 2, 2]));
  });
});

describe('Learner progress page', () => {
  const region = (name: string) => within(screen.getByRole('region', { name }));

  it('shows the attempts, the map of the lessons and what is still weak, lesson by lesson', async () => {
    open(LEARNER_URL);

    expect(await screen.findByRole('heading', { name: 'Bài đã làm' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'An' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).slice(1).map((h) => h.textContent)).toEqual(['Bài đã làm', 'Bản đồ bài học', 'Còn yếu (1)']);
    expect(region('Bài đã làm').getAllByRole('link')).toHaveLength(2);
    expect(screen.getByText('Đang hiện 2 lần gần nhất trong tổng 23 lần.')).toBeInTheDocument();

    const [done, todo] = region('Chương 1').getAllByRole('listitem');
    expect(within(done).getByRole('link')).toHaveAccessibleName(
      `Bài 1: Bài 1. đã xong. 3 lần làm, cao nhất 80%, gần nhất 25%. ${formatDateTime('2026-12-20T08:00:00Z')}`
    );
    expect(todo).toHaveTextContent('Bài 2: Bài 2. chưa làm quiz');
    expect(within(todo).queryByRole('link')).not.toBeInTheDocument();
    expect(region('Chương 2').getByRole('listitem')).toHaveTextContent('Bài 1: Bài 3. chưa xong, bài không có quiz');

    const weak = region('Bài 1');
    expect(weak.getByRole('listitem')).toHaveTextContent('Đã sai 4 lần');
    expect(weak.getByText('你好')).toHaveAttribute('lang', 'zh');
  });

  it('marks a lesson that was tried and not passed, and shows an item that is weak in two lessons in both', async () => {
    const lessons = progress.lessons.map((lesson, index) =>
      index === 1 ? { ...lesson, attemptCount: 1, bestScorePercent: 10, latestScorePercent: 10, latestAttemptId: 'a-9' } : lesson
    );
    const weakWords = [{ ...progress.weakWords[0], lessons: [{ id: 'l-2', title: 'Bài 2' }, { id: 'l-1', title: 'Bài 1' }] }];
    open(LEARNER_URL, { [`GET ${API}/learners/id-An`]: { ...progress, lessons, weakWords, weakTotal: 101 } });
    expect(await screen.findByRole('link', { name: /^Bài 2: Bài 2\. chưa đạt\. 1 lần làm/ })).toBeInTheDocument();
    const weak = screen.getByRole('region', { name: 'Còn yếu (101)' });
    expect(within(weak).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Bài 1 (1)', 'Bài 2 (1)']);
    expect(weak).toHaveTextContent('Đang hiện 1/101 mục.');
  });

  it('shows a learner who has not started', async () => {
    open(LEARNER_URL, {
      [`GET ${API}/learners/id-An`]: { ...progress, learner: learner('An'), lessons: [], weakTotal: 0, weakWords: [], attemptTotal: 0, recentAttempts: [] },
    });

    expect(await screen.findByText(/^Chưa học · Ghi danh/)).toBeInTheDocument();
    expect(screen.getAllByText('Chưa làm quiz nào.')).toHaveLength(2);
    expect(screen.getByText('Khóa học chưa có bài nào.')).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    const answers = [failure(400, 'Lỗi thử'), () => progress];
    const { actor } = open(LEARNER_URL, { [`GET ${API}/learners/id-An`]: () => answers.shift()!() });

    expect(await screen.findByText('Lỗi thử')).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByRole('heading', { name: 'Bài đã làm' })).toBeInTheDocument();
  });

  it('says when the learner is not in this class', async () => {
    open('/manage/courses/c-1/learners/nobody');

    expect(await screen.findByText('Không tìm thấy người học này trong khóa học.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Người sau' })).not.toBeInTheDocument();
  });

  it('goes through the class in the order of its table, and leaves the history alone', async () => {
    const { actor } = open(`${CLASS_URL}?sort=name`, { [`GET ${API}/learners/${encodeURIComponent('id-Bình')}`]: { ...progress, learner: learners.learners[0] } });
    await actor.click(await screen.findByRole('link', { name: 'An' }));
    expect(window.location.search).toBe('?sort=name');
    const next = await screen.findByRole('button', { name: 'Người sau' });
    expect(screen.getByRole('button', { name: 'Người trước' })).toHaveAttribute('aria-disabled', 'true');
    await actor.click(next);
    expect(await screen.findByRole('heading', { name: 'Bình' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Người sau' })).toHaveFocus();
    expect(decodeURI(window.location.pathname + window.location.search)).toBe(`${CLASS_URL}/id-Bình?sort=name`);

    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toBe(CLASS_URL));
    expect(await screen.findByRole('combobox', { name: 'Sắp xếp' })).toHaveValue('name');
  });

  it('finds someone in the list of the class, without accents or by email, and says when that list is cut', async () => {
    open(LEARNER_URL, { [`GET ${API}/learners`]: { ...learners, total: 501 } });
    const side = within(await screen.findByRole('region', { name: 'Danh sách lớp' }));
    const search = await side.findByRole('searchbox', { name: 'Tìm người học' });
    const names = () => side.queryAllByRole('link').map((link) => link.textContent);
    await waitFor(() => expect(names()).toEqual(['Chi 10%', 'An 100%', 'Bình 50%']));
    expect(side.getByRole('link', { name: 'An 100%' })).toHaveAttribute('aria-current', 'page');
    expect(side.getByText('Đang hiện 3/501 người.')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'BINH' } });
    expect(names()).toEqual(['Bình 50%']);
    fireEvent.change(search, { target: { value: 'chi@example' } });
    expect(names()).toEqual(['Chi 10%']);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(side.getByText('Không có ai khớp.')).toBeInTheDocument();
  });
});

describe('An attempt of a learner', () => {
  it('returns to the class with one Back after opening and closing two attempts', async () => {
    const { actor } = open(CLASS_URL);
    await actor.click(await screen.findByRole('link', { name: 'An' }));
    (await screen.findByRole('link', LIST_LINK)).focus();
    await actor.keyboard('{Enter}');

    expect(await attemptShown()).toBeInTheDocument();
    expect(window.location.search).toBe('?attempt=a-1');
    expect(screen.getByRole('heading', { name: 'Bài 1' })).toHaveFocus();

    closeAttempt();
    await attemptClosed();
    await waitFor(() => expect(screen.getByRole('link', LIST_LINK)).toHaveFocus());

    // The same attempt from the map: back to that link, not to the one in the list.
    await actor.click(screen.getByRole('link', MAP_LINK));
    await attemptShown();
    closeAttempt();
    await attemptClosed();
    await waitFor(() => expect(screen.getByRole('link', MAP_LINK)).toHaveFocus());

    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toBe(CLASS_URL));
    expect(await screen.findByRole('heading', { name: 'Người học (3)' })).toBeInTheDocument();
  });

  it('goes back only once when it is closed twice, and can be closed again after Forward', async () => {
    const { actor } = open(CLASS_URL);
    await actor.click(await screen.findByRole('link', { name: 'An' }));
    await actor.click(await screen.findByRole('link', MAP_LINK));
    await attemptShown();

    // Counted, because jsdom merges two moves asked for at the same moment and browsers may not.
    const go = vi.spyOn(window.history, 'go');
    closeAttempt();
    closeAttempt();
    await attemptClosed();
    await settle();
    expect(go.mock.calls).toEqual([[-1]]);
    expect(window.location.pathname).toBe(LEARNER_URL);

    act(() => window.history.forward());
    await attemptShown();
    closeAttempt();
    await attemptClosed();
    expect(window.location.pathname + window.location.search).toBe(LEARNER_URL);
  });

  it('stays on the page of the learner when it was opened by its address, and Back does not open it again', async () => {
    window.history.pushState({}, '', CLASS_URL);
    open(`${LEARNER_URL}?attempt=a-1`);
    await attemptShown();

    closeAttempt();
    await attemptClosed();
    await settle();
    expect(window.location.pathname).toBe(LEARNER_URL);

    act(() => window.history.back());
    expect(await screen.findByRole('heading', { name: 'Người học (3)' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(CLASS_URL);
  });

  it('lets the keyboard reach the answers and what scrolls', async () => {
    const { actor } = open(`${LEARNER_URL}?attempt=a-1`);
    const first = await screen.findByRole('button', { name: 'Câu 1, sai' });
    screen.getByRole('button', { name: 'Đúng (1)' }).focus();
    await actor.tab();
    expect(first).toHaveFocus();
    await actor.keyboard('{Enter}');
    const stops: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      await actor.tab();
      stops.push(document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent!.trim());
    }
    expect(stops).toEqual(['Trước', 'Sau', 'Đóng hộp thoại', 'Câu hỏi']);
  });

  it('shows the word and what is known about each answer, and nothing the API did not send', async () => {
    open(`${LEARNER_URL}?attempt=a-1`);
    fireEvent.click(await screen.findByRole('button', { name: 'Câu 1, sai' }));
    const body = () => screen.getByRole('region', { name: 'Câu hỏi' });
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Sau' }));

    expect(body()).toHaveTextContent('Nghe và chọn từ đúng.Từ được hỏi: 你好Đã trả lời: 再见Đáp án đúng: 你好');
    expect(within(body()).getByText('再见')).toHaveAttribute('lang', 'zh');
    next();
    expect(screen.getByRole('dialog', { name: 'Câu 2' })).toHaveTextContent('Bỏ trống');
    expect(body()).toHaveTextContent('Từ được hỏi: 谢谢Đã trả lời: (bỏ trống)Đáp án hiện tại: 谢谢 / 多谢');
    expect(body()).toHaveTextContent('Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.');
    expect(body()).not.toHaveTextContent('Đáp án đúng');
    next();
    expect(body()).toHaveTextContent('Đề của câu này đã được sửa sau lần làm');
    expect(body()).not.toHaveTextContent(/Đáp án (đúng|hiện tại)|Từ được hỏi/);
    next();
    expect(body()).toHaveTextContent('Câu này đã bị xóa sau lần làm');
    expect(body()).not.toHaveTextContent(/Đáp án (đúng|hiện tại)/);
    expect(screen.getByRole('dialog', { name: 'Câu 4' })).toHaveTextContent('Đúng');
    expect(screen.queryByRole('region', { name: 'Bài đọc' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Câu đã xóa khỏi quiz', hidden: true })).toHaveTextContent('1/1 đúng');
  });

  it('shows a question as the learner saw it, with its passage, options and explanation', async () => {
    const reading = {
      options: ['any', 'no'], currentAnswers: ['no'], givenAnswer: 'any', explanation: 'Vì là câu phủ định.', audioText: null, passageId: 'p-1',
    };
    open(`${LEARNER_URL}?attempt=a-1`, {
      [`GET ${API}/learners/id-An/attempts/a-1`]: {
        ...detail,
        answers: [
          answer({ ...reading, prompt: 'Chỗ trống (17)' }),
          answer({ ...reading, prompt: 'Chỗ trống (18)', questionState: 'Edited', givenAnswer: 'some' }),
          answer({ prompt: 'Gõ từ', options: [], currentAnswers: ['[b]'], givenAnswer: '[u]x[/u]', explanation: null, audioText: '你好', passageId: null }),
          // The API sends no options: the answer may still be one of them, with marks.
          answer({ prompt: 'Đề cũ', questionState: 'PromptChanged', options: [], givenAnswer: '[u]y[/u]', explanation: null, audioText: null, passageId: null }),
        ],
        passages: [{ id: 'p-1', title: 'Thư gửi bạn', content: 'There is (17) time.', source: null, isEdited: true }],
      } satisfies LearnerAttemptDetail,
    });
    const group = await screen.findByRole('region', { name: 'Bài đọc 1' });
    expect(within(group).getAllByRole('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Câu 1, sai' }));
    const body = () => screen.getByRole('region', { name: 'Câu hỏi' });
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Sau' }));

    expect(screen.getByRole('region', { name: 'Bài đọc' })).toHaveTextContent(/^Bài đọc này đã thay đổi.*Thư gửi bạnThere is \(17\) time\.$/);
    expect(body()).toHaveTextContent('Chỗ trống (17)A. any Đã chọnB. no Đáp án đúngGiải thích: Vì là câu phủ định.');
    next();
    expect(body()).toHaveTextContent('Đã trả lời: someA. any B. no Đáp án hiện tạiCâu này đã thay đổi sau lần làm');
    next();
    expect(screen.queryByRole('region', { name: 'Bài đọc' })).not.toBeInTheDocument();
    expect(within(body()).getByRole('button', { name: 'Hiện chữ' })).toBeInTheDocument();
    expect(body()).toHaveTextContent('Đã trả lời: [u]x[/u]Đáp án đúng: [b]');
    next();
    expect(body()).toHaveTextContent('Đã trả lời: yĐề của câu này đã được sửa sau lần làm');
  });

  it('says when it does not exist, and the way back still works', async () => {
    const { actor } = open(`${LEARNER_URL}?attempt=someone-elses`);
    expect(await screen.findByText('Không tìm thấy lần làm quiz này.')).toBeInTheDocument();
    closeAttempt();
    await attemptClosed();
    await actor.click(screen.getByRole('link', MAP_LINK));
    expect(await attemptShown()).toBeInTheDocument();
  });

  describe('of one lesson after another learner', () => {
    const binh = learners.learners[0];
    const ofBinh = {
      [`GET ${API}/learners/${encodeURIComponent('id-Bình')}`]: {
        // The latest attempt is not among the recent ones.
        ...progress, learner: binh, recentAttempts: [], lessons: [{ ...progress.lessons[0], latestAttemptId: 'b-7' }, ...progress.lessons.slice(1)],
      },
      [`GET ${API}/learners/${encodeURIComponent('id-Bình')}/attempts/b-7`]: { ...detail, attempt: attempt('b-7', { correctCount: 3, scorePercent: 75 }) },
    };

    it('shows the latest attempt of each, and says who has not done it', async () => {
      const { actor } = open(`${LEARNER_URL}?attempt=a-0`, {
        ...ofBinh,
        [`GET ${API}/learners/id-An/attempts/a-0`]: { ...detail, attempt: attempt('a-0', { isLatest: false }) },
        [`GET ${API}/learners/id-Chi`]: {
          ...progress, learner: learners.learners[2], recentAttempts: [], attemptTotal: 0,
          lessons: progress.lessons.map((lesson) => ({ ...lesson, isCompleted: false, attemptCount: 0, latestAttemptId: null })),
        },
      });
      expect(await screen.findByText(/Người này đã làm lại quiz sau đó/)).toBeInTheDocument();
      await actor.click(await screen.findByRole('button', { name: 'Người sau' }));
      expect(await screen.findByText(/Đúng 3\/4 câu \(75%\)/)).toBeInTheDocument();
      expect(screen.getByText('Bình')).toBeInTheDocument();
      expect(window.location.search).toBe('?lesson=l-1');

      await actor.click(screen.getByRole('button', { name: 'Người trước' }));
      expect(await attemptShown()).toBeInTheDocument();
      await actor.click(screen.getByRole('button', { name: 'Người trước' }));
      expect(await screen.findByText('Chi chưa làm bài này.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Bài 1' })).toBeInTheDocument();
      closeAttempt();
      await attemptClosed();
      expect(decodeURI(window.location.pathname)).toBe(`${CLASS_URL}/id-Chi`);
    });

    it('says when the lesson is not in the course any more', async () => {
      open(`${LEARNER_URL}?lesson=gone`);
      expect(await screen.findByText('Bài học này không còn trong khóa.')).toBeInTheDocument();
    });
  });
});
