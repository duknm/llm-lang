// LỊCH SỬ THAY ĐỔI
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
  lessonCount: 2, completedLessons: 0, progressPercent: 0, chapters: [],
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
const CLASS_URL = '/manage/courses/c-1/progress';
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
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });
const refocusWindow = () => act(async () => void window.dispatchEvent(new Event('visibilitychange')));

// jsdom has no layout, and the dialog only moves the focus between visible elements.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => {
  // App keeps one query cache for the whole file; signing out empties it.
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Class progress page', () => {
  it('opens from the manage page', async () => {
    const { actor, calls } = open('/manage');
    await actor.click(await screen.findByRole('heading', { name: 'Khóa HSK' }));
    await actor.click(await screen.findByRole('link', { name: 'Tiến độ lớp' }));

    expect(await screen.findByRole('heading', { name: 'Tiến độ lớp' })).toBeInTheDocument();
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
    const rows = within(screen.getByRole('region', { name: /^Người học/ })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Chưa học');
    expect(rows[0]).toHaveTextContent('Không có mục còn yếu');
    expect(rows[1]).toHaveTextContent(formatDateTime('2026-12-20T08:00:00Z'));
    expect(rows[1]).toHaveTextContent('Còn yếu: 1 từ, 2 câu hỏi');
    expect(screen.queryByText(/danh sách bị cắt/)).not.toBeInTheDocument();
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
    const answers = [failure(400, 'Lỗi thử'), () => weakWords];
    const { actor } = open(CLASS_URL, { [`GET ${API}/weak-words`]: () => answers.shift()!() });

    expect(await screen.findByText('Đang tải từ lớp hay sai...')).toBeInTheDocument();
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
    const { actor, calls } = open('/manage', {
      [`GET ${API}`]: withLesson,
      'DELETE /api/manage/lessons/l-1': undefined,
    });
    const paths = [`${API}/learners`, `${API}/weak-words`, `${API}/learners/id-An`, `${API}/learners/id-An/attempts/a-1`];
    const loads = () => paths.map((path) => calls.filter((c) => c.path === path).length);
    const visitTutorPages = async () => {
      await actor.click(await screen.findByRole('link', { name: 'Tiến độ lớp' }));
      await screen.findByText('你好');
      await actor.click(await screen.findByRole('link', { name: 'An' }));
      await actor.click(await screen.findByRole('link', { name: 'Xem lần gần nhất của bài Bài 1' }));
      await screen.findByText('Đề cũ');
    };
    await actor.click(await screen.findByRole('heading', { name: 'Khóa HSK' }));
    await visitTutorPages();
    expect(loads()).toEqual([1, 1, 1, 1]);

    await actor.keyboard('{Escape}');
    await attemptClosed();
    await actor.click(screen.getByRole('link', { name: 'Tiến độ lớp' }));
    await actor.click(await screen.findByRole('link', { name: 'Quản lý khóa học' }));
    await actor.click(await screen.findByRole('heading', { name: 'Khóa HSK' }));
    await actor.click(await screen.findByRole('button', { name: 'Xóa bài học Bài 1' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    await settle();
    await visitTutorPages();

    await waitFor(() => expect(loads()).toEqual([2, 2, 2, 2]));
  });
});

describe('Learner progress page', () => {
  it('shows the lessons, weak words and attempts', async () => {
    open(LEARNER_URL);

    expect(await screen.findByRole('heading', { name: 'An' })).toBeInTheDocument();
    const lessons = within(screen.getByRole('region', { name: 'Các bài học' })).getAllByRole('listitem');
    expect(lessons[0]).toHaveTextContent('đã xong');
    expect(lessons[0]).toHaveTextContent('3 lần làm · Cao nhất 80% · Gần nhất 25%');
    expect(lessons[1]).toHaveTextContent('chưa xong');
    expect(lessons[1]).toHaveTextContent('Chưa làm quiz');
    expect(lessons[2]).toHaveTextContent('Bài không có quiz');
    const weak = screen.getByRole('region', { name: 'Còn yếu (1)' });
    expect(weak).toHaveTextContent('Đã sai 4 lần');
    expect(within(weak).getByText('你好')).toHaveAttribute('lang', 'zh');
    expect(screen.getByText('Đang hiện 2 lần gần nhất trong tổng 23 lần.')).toBeInTheDocument();
  });

  it('shows a learner who has not started', async () => {
    open(LEARNER_URL, {
      [`GET ${API}/learners/id-An`]: { ...progress, learner: learner('An'), lessons: [], weakTotal: 0, weakWords: [], attemptTotal: 0, recentAttempts: [] },
    });

    expect(await screen.findByText('Chưa học')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa làm quiz nào.')).toHaveLength(2);
    expect(screen.getByText('Khóa học chưa có bài nào.')).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    const answers = [failure(400, 'Lỗi thử'), () => progress];
    const { actor } = open(LEARNER_URL, { [`GET ${API}/learners/id-An`]: () => answers.shift()!() });

    expect(await screen.findByText('Lỗi thử')).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByRole('heading', { name: 'An' })).toBeInTheDocument();
  });

  it('says when the learner is not in this class', async () => {
    open('/manage/courses/c-1/learners/nobody');

    expect(await screen.findByText('Không tìm thấy người học này trong khóa học.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại' })).not.toBeInTheDocument();
  });

  it('returns to the class with one Back after opening and closing two attempts', async () => {
    const { actor } = open(CLASS_URL);
    await actor.click(await screen.findByRole('link', { name: 'An' }));
    const link = await screen.findByRole('link', { name: `Bài 1, ${formatDateTime('2026-12-20T08:00:00Z')}` });
    link.focus();
    await actor.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết lần làm' });
    expect(await within(dialog).findByText(/Đúng 1\/4 câu \(25%\)/)).toBeInTheDocument();
    expect(window.location.search).toBe('?attempt=a-1');

    await actor.keyboard('{Escape}');
    await attemptClosed();
    expect(link).toHaveFocus();

    await actor.click(screen.getByRole('link', { name: 'Xem lần gần nhất của bài Bài 1' }));
    await actor.click(await screen.findByRole('button', { name: 'Đóng hộp thoại' }));
    await attemptClosed();

    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toBe(CLASS_URL));
    expect(await screen.findByRole('heading', { name: 'Tiến độ lớp' })).toBeInTheDocument();
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['X', () => fireEvent.click(screen.getByRole('button', { name: 'Đóng hộp thoại' }))],
  ])('goes back only once when %s is pressed twice, and can close the attempt again after Forward', async (_, close) => {
    const { actor } = open(CLASS_URL);
    await actor.click(await screen.findByRole('link', { name: 'An' }));
    await actor.click(await screen.findByRole('link', { name: 'Xem lần gần nhất của bài Bài 1' }));
    await screen.findByRole('dialog');

    // Counted, because jsdom merges two moves asked for at the same moment and browsers may not.
    const go = vi.spyOn(window.history, 'go');
    close();
    close();
    await attemptClosed();
    await settle();
    expect(go.mock.calls).toEqual([[-1]]);
    expect(window.location.pathname).toBe(LEARNER_URL);

    act(() => window.history.forward());
    await screen.findByRole('dialog');
    close();
    await attemptClosed();
    expect(window.location.pathname + window.location.search).toBe(LEARNER_URL);
  });

  it('stays on the page when closing an attempt opened by its address, and Back does not open it again', async () => {
    window.history.pushState({}, '', CLASS_URL);
    const { actor } = open(`${LEARNER_URL}?attempt=a-1`);
    await screen.findByText('Đề cũ');

    await actor.keyboard('{Escape}');
    await attemptClosed();
    await settle();
    expect(window.location.pathname).toBe(LEARNER_URL);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => window.history.back());
    expect(await screen.findByRole('heading', { name: 'Tiến độ lớp' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(CLASS_URL);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets the keyboard reach the answers, which scrolls them', async () => {
    const { actor } = open(`${LEARNER_URL}?attempt=a-1`);
    const answers = await screen.findByRole('region', { name: 'Các câu trả lời' });
    expect(within(answers).getAllByRole('listitem')).toHaveLength(4);

    await actor.tab();
    expect(screen.getByRole('button', { name: 'Đóng hộp thoại' })).toHaveFocus();
    await actor.tab();
    expect(answers).toHaveFocus();
  });

  it('opens the attempt of the address, with the word and what is known about the answer', async () => {
    open(`${LEARNER_URL}?attempt=a-1`);
    const dialog = within(await screen.findByRole('dialog', { name: 'Chi tiết lần làm' }));
    await dialog.findByText('Đề cũ');
    const [unchanged, edited, promptChanged, deleted] = dialog.getAllByRole('listitem');

    expect(unchanged).toHaveTextContent('Nghe và chọn từ đúng.Từ được hỏi: 你好Đã trả lời: 再见Đáp án đúng: 你好');
    expect(within(unchanged).getByText('再见')).toHaveAttribute('lang', 'zh');
    expect(edited).toHaveTextContent('Từ được hỏi: 谢谢Đã trả lời: (bỏ trống)Đáp án hiện tại: 谢谢 / 多谢');
    expect(edited).toHaveTextContent('Câu này đã thay đổi sau lần làm, đáp án lúc đó có thể khác.');
    expect(edited).not.toHaveTextContent('Đáp án đúng');
    expect(promptChanged).toHaveTextContent('Đề của câu này đã được sửa sau lần làm');
    expect(promptChanged).not.toHaveTextContent(/Đáp án (đúng|hiện tại)|Từ được hỏi/);
    expect(deleted).toHaveTextContent('Câu này đã bị xóa sau lần làm');
    expect(deleted).not.toHaveTextContent(/Đáp án (đúng|hiện tại)/);
  });

  it('says when the attempt does not exist, and the page behind still works', async () => {
    const { actor } = open(`${LEARNER_URL}?attempt=someone-elses`);
    const dialog = within(await screen.findByRole('dialog', { name: 'Chi tiết lần làm' }));

    expect(await dialog.findByText('Không tìm thấy lần làm quiz này.')).toBeInTheDocument();
    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
    await actor.click(screen.getByRole('link', { name: 'Xem lần gần nhất của bài Bài 1' }));
    expect(await screen.findByText('Đề cũ')).toBeInTheDocument();
  });
});
