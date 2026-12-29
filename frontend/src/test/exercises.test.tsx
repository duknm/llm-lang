// LỊCH SỬ THAY ĐỔI
// 2026-12-29: rời trang trước khi xóa cache, để dữ liệu của test này không lọt sang test sau
// 2026-12-29: bấm lại tab khi đang lọc, xóa bộ lọc, câu đang mở bị xóa ở nơi khác, bài không có quiz
// 2026-12-29: tạo file, tab Bài tập: danh sách bài, kết quả một bài, qua lại với bài làm của người học, tỉ lệ đúng theo chương

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import { formatDateTime } from '@/lib/utils';
import type {
  CourseDetail,
  CourseQuiz,
  CourseQuizSummary,
  CourseQuizzes,
  LearnerAttemptDetail,
  LearnerProgress,
  QuestionStats,
  QuizLearner,
} from '@/types/api';

const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: 'zh-CN' };
const LESSONS = [['l-1', 'Đọc hiểu'], ['l-2', 'Nghe'], ['l-3', 'Đọc nhanh']];

const course: CourseDetail = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Miz', slug: 'hsk', title: 'Khóa HSK', description: '', level: 'Beginner',
  languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Published', orderIndex: 1, chapterCount: 1,
  lessonCount: 3, completedLessons: 0, progressPercent: 0,
  chapters: [{
    id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1,
    lessons: LESSONS.map(([id, title]) => ({ id, chapterId: 'ch-1', title, orderIndex: 1, isCompleted: false })),
  }],
};

const summary = (lessonId: string, title: string, extra: Partial<CourseQuizSummary> = {}): CourseQuizSummary => ({
  lessonId, title, chapterId: 'ch-1', chapterTitle: 'Chương 1', attemptedLearners: 0, passedLearners: 0,
  averageScorePercent: null, lastSubmittedAt: null, ...extra,
});
const SUBMITTED = '2026-12-20T08:00:00Z';
const quizzes: CourseQuizzes = {
  learnerCount: 6,
  quizzes: [
    summary('l-1', 'Đọc hiểu', { attemptedLearners: 4, passedLearners: 3, averageScorePercent: 62, lastSubmittedAt: SUBMITTED }),
    summary('l-2', 'Nghe'),
    summary('l-3', 'Đọc nhanh', { chapterId: 'ch-2', chapterTitle: 'Chương 2' }),
  ],
  chapters: [{ chapterId: 'ch-1', title: 'Chương 1', correctCount: 25, totalCount: 40, correctPercent: 62, attemptedLearners: 4 }],
};

const taker = (displayName: string, scorePercent: number, day: number, extra: Partial<QuizLearner> = {}): QuizLearner => ({
  userId: `id-${displayName}`, displayName, email: `${displayName}@example.test`, latestAttemptId: `a-${displayName}`,
  submittedAt: `2026-12-${day}T08:00:00Z`, scorePercent, passed: scorePercent >= 50, bestScorePercent: scorePercent, attemptCount: 1, ...extra,
});

const question = (id: string, extra: Partial<QuestionStats> = {}): QuestionStats => ({
  id, type: 'SingleChoice', prompt: `Đề ${id}`, answers: ['B'], explanation: null, audioText: null, wordText: null, passageId: null,
  answeredLearners: 4, wrongLearners: 0, blankLearners: 0, wrongPercent: 0,
  options: [{ text: 'A', learners: 0 }, { text: 'B', learners: 4 }], unmatchedLearners: 0, wrongAnswers: [], hasEditedAnswers: false, ...extra,
});

const quiz: CourseQuiz = {
  language: chinese, lessonId: 'l-1', title: 'Đọc hiểu', passPercent: 50, learnerCount: 6, attemptedLearners: 4, passedLearners: 3,
  averageScorePercent: 62, highestScorePercent: 100, lowestScorePercent: 25,
  // In no order that a choice of the page gives.
  attempted: [taker('Chi', 75, 17), taker('Binh', 25, 18, { attemptCount: 3, bestScorePercent: 90 }), taker('Dat', 100, 19), taker('An', 50, 20)],
  notAttempted: ['Em', 'Giang'].map((name) => ({ userId: `id-${name}`, displayName: name, email: `${name}@example.test` })),
  passages: [{ id: 'p-1', title: 'Chợ', content: 'Đoạn văn về chợ.', source: null }],
  questions: [
    question('q-1', {
      passageId: 'p-1', answeredLearners: 4, wrongLearners: 3, blankLearners: 1, wrongPercent: 75, explanation: 'Vì là chợ.',
      options: [{ text: 'A', learners: 2 }, { text: 'B', learners: 1 }],
    }),
    question('q-2', { passageId: 'p-1', wrongLearners: 1, wrongPercent: 25, options: [{ text: 'A', learners: 0 }, { text: 'B', learners: 3 }], unmatchedLearners: 1, hasEditedAnswers: true }),
    // As many are wrong as at the first one, of fewer: the hardest.
    question('q-3', {
      type: 'TypedAnswer', answers: ['chợ', 'cái chợ'], options: [], answeredLearners: 3, wrongLearners: 3, wrongPercent: 100,
      wrongAnswers: [{ text: 'cho', learners: 2 }],
    }),
    question('q-4', { answeredLearners: 0, wrongPercent: null, options: [{ text: 'A', learners: 0 }, { text: 'B', learners: 0 }] }),
  ],
};

const progressOf = ({ userId, displayName, email, latestAttemptId }: QuizLearner): LearnerProgress => ({
  courseTitle: 'Khóa HSK', language: chinese,
  learner: {
    userId, displayName, email, enrolledAt: '2026-12-01T00:00:00Z', completedLessons: 0, totalLessons: 3, progressPercent: 0,
    lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0,
  },
  lessons: [{
    lessonId: 'l-1', title: 'Đọc hiểu', chapterTitle: 'Chương 1', isCompleted: false, hasQuiz: true, attemptCount: 1,
    bestScorePercent: 50, latestScorePercent: 50, latestAttemptAt: SUBMITTED, latestAttemptId,
  }],
  weakTotal: 0, weakWords: [], attemptTotal: 1, recentAttempts: [],
});
const attemptOf = ({ latestAttemptId, scorePercent, passed }: QuizLearner): LearnerAttemptDetail => ({
  language: chinese,
  attempt: {
    id: latestAttemptId, lessonId: 'l-1', lessonTitle: 'Đọc hiểu', submittedAt: SUBMITTED, correctCount: scorePercent / 25,
    totalCount: 4, scorePercent, passed, isLatest: true,
  },
  answers: [],
});

const API = '/api/manage/courses/c-1';
const LIST_URL = '/manage/courses/c-1/exercises';
const RESULT_URL = `${LIST_URL}/lessons/l-1`;
const RESULT_API = `GET ${API}/quizzes/l-1`;
const learnerUrl = (name: string) => `/manage/courses/c-1/learners/id-${name}`;
const failure = (status: number) => () => new Response('{}', { status });
const address = () => window.location.pathname + window.location.search;

function open(url: string, extra: Record<string, unknown> = {}, role = 'Author') {
  setStoredToken('jwt');
  const routes: Record<string, unknown> = {
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Miz', role, createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/languages': [chinese],
    'GET /api/manage/courses': [course],
    [`GET ${API}`]: course,
    [`GET ${API}/quizzes`]: quizzes,
    [RESULT_API]: quiz,
    [`GET ${API}/learners`]: { total: 4, learners: quiz.attempted.map((t) => progressOf(t).learner) },
    [`GET ${API}/weak-words`]: { language: chinese, attemptedLearners: 0, total: 0, items: [] },
    ...Object.fromEntries(
      quiz.attempted.flatMap((t) => [
        [`GET ${API}/learners/${t.userId}`, progressOf(t)],
        [`GET ${API}/learners/${t.userId}/attempts/${t.latestAttemptId}`, attemptOf(t)],
      ])
    ),
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', url);
  const view = render(<App />);
  return { actor: userEvent.setup(), calls, routes, view };
}

const openTab = () =>
  within(screen.getByRole('navigation', { name: 'Các phần của khóa học' })).getAllByRole('link', { current: 'page' }).map((l) => l.textContent);
const rows = () => within(screen.getByRole('main')).getAllByRole('listitem').map((row) => within(row).getAllByRole('link')[0].textContent);
const takers = () =>
  within(screen.getByRole('region', { name: /^Học viên đã làm/ })).getAllByRole('link').map((link) => link.textContent);
const resultShown = () => screen.findByRole('heading', { name: 'Học viên đã làm (4)' });
const attemptShown = (percent: number) => screen.findByText(new RegExp(`\\(${percent}%\\)`));
const cell = (name: string) => screen.getByRole('button', { name });
const openWindow = () => within(screen.getByRole('dialog'));
/** Of the open question, one for each option or answer. */
const lines = () => openWindow().getAllByRole('listitem').map((row) => row.textContent?.replace(/\s+/g, ' '));

// jsdom has no layout, and the dialog only moves the focus between visible elements.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing. Otherwise the
  // page of this test loads its data again at once, and the next test may see it.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('The exercises of a course', () => {
  it('are a tab between the learners and the settings, by chapter, with the numbers of the class', async () => {
    const { actor } = open('/manage/courses/c-1/learners');
    const tabs = within(await screen.findByRole('navigation', { name: 'Các phần của khóa học' }));
    expect(tabs.getAllByRole('link').map((l) => l.textContent)).toEqual(['Nội dung', 'Học viên', 'Bài tập', 'Cài đặt']);
    await actor.click(tabs.getByRole('link', { name: 'Bài tập' }));

    expect(await screen.findByRole('heading', { name: 'Bài tập' })).toBeInTheDocument();
    expect(address()).toBe(LIST_URL);
    expect(openTab()).toEqual(['Bài tập']);
    const first = within(await screen.findByRole('region', { name: 'Chương 1' })).getAllByRole('listitem');
    expect(first).toHaveLength(2);
    expect(first[0]).toHaveTextContent(`Nộp gần nhất: ${formatDateTime(SUBMITTED)}`);
    expect(first[0]).toHaveTextContent('4/6 đã làm');
    expect(first[0]).toHaveTextContent('62% trung bình');
    expect(first[0]).toHaveTextContent('3/4 đạt');
    expect(first[1]).toHaveTextContent('Chưa ai làm');
    expect(first[1]).toHaveTextContent('0/6 đã làm');
    expect(first[1]).toHaveTextContent('Chưa có điểm');
    expect(within(screen.getByRole('region', { name: 'Chương 2' })).getAllByRole('listitem')).toHaveLength(1);
    expect(within(first[0]).getByRole('link', { name: 'Sửa quiz: Đọc hiểu' })).toHaveAttribute('href', '/manage/courses/c-1/lessons/l-1/quiz');

    await actor.click(within(first[0]).getByRole('link', { name: 'Đọc hiểu' }));
    expect(await resultShown()).toBeInTheDocument();
    expect(address()).toBe(RESULT_URL);
    expect(openTab()).toEqual(['Bài tập']);
  });

  it('are searched without accents and filtered, which Back finds again', async () => {
    const { actor } = open(LIST_URL);
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Tìm bài' }), { target: { value: 'doc' } });
    expect(rows()).toEqual(['Đọc hiểu', 'Đọc nhanh']);
    expect(screen.getByText('Hiện 2/3 bài')).toBeInTheDocument();
    await actor.selectOptions(screen.getByRole('combobox', { name: 'Hiện bài nào' }), 'Chưa ai làm');
    expect(rows()).toEqual(['Đọc nhanh']);
    await actor.selectOptions(screen.getByRole('combobox', { name: 'Hiện bài nào' }), 'Đã có người làm');
    expect(rows()).toEqual(['Đọc hiểu']);
    await waitFor(() => expect(address()).toBe(`${LIST_URL}?q=doc&state=taken`));

    await actor.click(screen.getByRole('link', { name: 'Đọc hiểu' }));
    await resultShown();
    act(() => window.history.back());
    expect(await screen.findByRole('searchbox', { name: 'Tìm bài' })).toHaveValue('doc');
    expect(rows()).toEqual(['Đọc hiểu']);
  });

  it('shows everything again when the tab is pressed, and Back finds the filter', async () => {
    const { actor } = open(LIST_URL);
    const box = await screen.findByRole('searchbox', { name: 'Tìm bài' });
    fireEvent.change(box, { target: { value: 'doc' } });
    await waitFor(() => expect(address()).toBe(`${LIST_URL}?q=doc`));
    expect(rows()).toEqual(['Đọc hiểu', 'Đọc nhanh']);

    const tabs = within(screen.getByRole('navigation', { name: 'Các phần của khóa học' }));
    await actor.click(tabs.getByRole('link', { name: 'Bài tập' }));
    await waitFor(() => expect(address()).toBe(LIST_URL));
    await waitFor(() => expect(box).toHaveValue(''));
    expect(rows()).toEqual(['Đọc hiểu', 'Nghe', 'Đọc nhanh']);

    act(() => window.history.back());
    await waitFor(() => expect(box).toHaveValue('doc'));
    expect(rows()).toEqual(['Đọc hiểu', 'Đọc nhanh']);
  });

  it('keeps every letter and the place in the box while typing fast in the middle', async () => {
    const { actor } = open(`${LIST_URL}?q=dieu`);
    const box = await screen.findByRole<HTMLInputElement>('searchbox', { name: 'Tìm bài' });
    await actor.type(box, 'oc h', { initialSelectionStart: 1, initialSelectionEnd: 2 });
    expect(box).toHaveValue('doc heu');
    expect(box.selectionStart).toBe(5);
    await waitFor(() => expect(address()).toBe(`${LIST_URL}?q=doc+heu`));
    expect(box).toHaveValue('doc heu');
    expect(box.selectionStart).toBe(5);
  });

  it('can be shown all again with one button, which leaves the focus on the heading', async () => {
    const { actor } = open(`${LIST_URL}?q=ngh&state=untaken`);
    await screen.findByRole('link', { name: 'Nghe' });
    await actor.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(rows()).toEqual(['Đọc hiểu', 'Nghe', 'Đọc nhanh']);
    expect(screen.getByRole('searchbox', { name: 'Tìm bài' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Hiện bài nào' })).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Bài tập' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).not.toBeInTheDocument();
    await waitFor(() => expect(address()).toBe(LIST_URL));
  });

  it('takes the filter from the address, and an unknown one shows everything', async () => {
    open(`${LIST_URL}?q=ngh&state=abc`);
    await screen.findByRole('link', { name: 'Nghe' });
    expect(rows()).toEqual(['Nghe']);
    expect(screen.getByRole('combobox', { name: 'Hiện bài nào' })).toHaveValue('');
  });

  it.each([
    ['no quiz', { ...quizzes, quizzes: [], chapters: [] }, /chưa có bài nào có quiz/],
    ['an empty class', { ...quizzes, learnerCount: 0 }, /Lớp chưa có người học nào/],
  ])('says so with %s, without a filter', async (_, data, message) => {
    open(LIST_URL, { [`GET ${API}/quizzes`]: data });
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    open(`${LIST_URL}?q=xyz`);
    expect(await screen.findByText('Không có bài nào khớp với bộ lọc.')).toBeInTheDocument();
  });

  it('offers to try again after an error', async () => {
    const { actor, routes } = open(LIST_URL, { [`GET ${API}/quizzes`]: failure(400) });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    routes[`GET ${API}/quizzes`] = quizzes;
    await actor.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByRole('link', { name: 'Nghe' })).toBeInTheDocument();
  });

  it.each([LIST_URL, RESULT_URL])('keeps learners out of %s without asking the API', async (url) => {
    const { calls } = open(url, {}, 'Learner');
    expect(await screen.findByText(/Không có quyền truy cập/)).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/api/manage'))).toBe(false);
  });
});

describe('The results of an exercise', () => {
  it('sums up the class, and lists who has done it and who has not', async () => {
    open(RESULT_URL);
    await resultShown();
    expect(screen.getByRole('heading', { name: 'Đọc hiểu' })).toBeInTheDocument();
    const tiles = within(screen.getByRole('list', { name: 'Tóm tắt' })).getAllByRole('listitem').map((tile) => tile.textContent);
    expect(tiles).toEqual([
      'Đã làm 4/6 2 người chưa làm',
      'Điểm trung bình 62% cao nhất 100%, thấp nhất 25%',
      'Đạt 3/4 hiện cần 50% để đạt',
      'Sai nhiều nhất Câu 3 3/3 người sai',
    ]);
    const [lowest, next] = within(screen.getByRole('region', { name: /^Học viên đã làm/ })).getAllByRole('listitem');
    expect(lowest).toHaveTextContent(`${formatDateTime('2026-12-18T08:00:00Z')} · 3 lần làm · cao nhất 90%`);
    expect(lowest).toHaveTextContent('25% Chưa đạt');
    expect(next).toHaveTextContent('50% Đạt');
    expect(next).not.toHaveTextContent('cao nhất');
    expect(screen.getByText(/^Chưa làm \(2\):/).parentElement).toHaveTextContent('Chưa làm (2): Em, Giang');
    expect(screen.getByRole('link', { name: 'Sửa quiz' })).toHaveAttribute('href', '/manage/courses/c-1/lessons/l-1/quiz');
  });

  it('sorts the learners, and keeps the order in the address', async () => {
    const { actor } = open(RESULT_URL);
    await resultShown();
    expect(takers()).toEqual(['Binh', 'An', 'Chi', 'Dat']);
    for (const [label, sort, order] of [
      ['Điểm cao trước', 'high', ['Dat', 'Chi', 'An', 'Binh']],
      ['Nộp gần nhất', 'recent', ['An', 'Dat', 'Binh', 'Chi']],
      ['Tên', 'name', ['An', 'Binh', 'Chi', 'Dat']],
      ['Điểm thấp trước', 'low', ['Binh', 'An', 'Chi', 'Dat']],
    ] as const) {
      await actor.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp học viên' }), label);
      expect(takers()).toEqual(order);
      expect(address()).toBe(sort === 'low' ? RESULT_URL : `${RESULT_URL}?sort=${sort}`);
    }
  });

  it('shows the questions by passage, each with how many got it wrong', async () => {
    open(RESULT_URL);
    await resultShown();
    const names = (region: string) =>
      within(screen.getByRole('region', { name: region })).getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.textContent]);
    expect(names('Bài đọc 1')).toEqual([['Câu 1, 75 phần trăm sai', '175%'], ['Câu 2, 25 phần trăm sai', '225%']]);
    expect(names('Câu không thuộc bài đọc')).toEqual([['Câu 3, 100 phần trăm sai', '3100%'], ['Câu 4, chưa ai trả lời', '4–']]);
    expect(screen.getByText(/^Câu 2 đã được sửa sau khi có người làm/)).toBeInTheDocument();
  });

  it('opens a question with its passage and who chose what, and goes through the others', async () => {
    const { actor } = open(RESULT_URL);
    await resultShown();
    await actor.click(cell('Câu 1, 75 phần trăm sai'));

    let dialog = openWindow();
    expect(dialog.getByRole('heading', { name: 'Câu 1' })).toBeInTheDocument();
    expect(dialog.getByRole('region', { name: 'Bài đọc' })).toHaveTextContent('Đoạn văn về chợ.');
    expect(dialog.getByText('3/4 người sai (75%)')).toBeInTheDocument();
    expect(dialog.getByText('Vì là chợ.', { exact: false })).toBeInTheDocument();
    expect(lines()).toEqual([
      'A. A 2 người',
      'B. B Đáp án đúng 1 người',
      'Bỏ trống 1 người',
    ]);

    await actor.click(dialog.getByRole('button', { name: 'Sau' }));
    dialog = openWindow();
    expect(lines()).toEqual([
      'A. A 0 người',
      'B. B Đáp án hiện tại 3 người',
      'Lựa chọn không còn trong câu này 1 người',
    ]);
    expect(dialog.getByText(/Đúng hay sai vẫn tính như lúc nộp/)).toBeInTheDocument();

    await actor.click(dialog.getByRole('button', { name: 'Sau' }));
    dialog = openWindow();
    expect(dialog.queryByRole('region', { name: 'Bài đọc' })).not.toBeInTheDocument();
    expect(dialog.getByText(/^Đáp án đúng:/)).toHaveTextContent('Đáp án đúng: chợ / cái chợ');
    expect(lines()).toEqual(['cho 2 người', 'Câu trả lời sai khác 1 người']);

    await actor.click(dialog.getByRole('button', { name: 'Sau' }));
    expect(openWindow().getByText(/Chưa có câu trả lời nào/)).toBeInTheDocument();
    expect(openWindow().getByRole('button', { name: 'Sau' })).toHaveAttribute('aria-disabled', 'true');

    await actor.keyboard('{Escape}');
    await waitFor(() => expect(cell('Câu 4, chưa ai trả lời')).toHaveFocus());
  });

  it('opens the hardest question from its tile, and gives the focus back to it', async () => {
    const { actor } = open(RESULT_URL);
    await resultShown();
    const tile = screen.getByRole('button', { name: /^Sai nhiều nhất/ });
    await actor.click(tile);
    expect(openWindow().getByRole('heading', { name: 'Câu 3' })).toBeInTheDocument();
    await actor.keyboard('{Escape}');
    await waitFor(() => expect(tile).toHaveFocus());
  });

  it('has no empty list for a typed question that everyone got right', async () => {
    const allRight = question('q-1', { type: 'TypedAnswer', answers: ['chợ'], options: [] });
    const { actor } = open(RESULT_URL, { [RESULT_API]: { ...quiz, passages: [], questions: [allRight] } });
    await resultShown();
    await actor.click(cell('Câu 1, 0 phần trăm sai'));
    expect(openWindow().getByText(/^Đáp án đúng:/)).toBeInTheDocument();
    expect(openWindow().queryByRole('list')).not.toBeInTheDocument();
  });

  describe('when the open question goes away elsewhere', () => {
    const GONE = 'Câu vừa xem không còn trong quiz.';
    const without = (id: string) => ({ ...quiz, questions: quiz.questions.filter((q) => q.id !== id) });
    const realNow = Date.now;
    let later = 0;
    /** As after coming back to this tab: what is on screen is older than the 10 seconds it stays fresh. */
    const reload = async (calls: { path: string }[]) => {
      const before = calls.length;
      later += 11_000;
      vi.spyOn(Date, 'now').mockImplementation(() => realNow() + later);
      act(() => void window.dispatchEvent(new Event('visibilitychange')));
      await waitFor(() => expect(calls.slice(before).some((c) => c.path === `${API}/quizzes/l-1`)).toBe(true));
    };
    const told = () => screen.getAllByRole('status').map((status) => status.textContent);

    it('says so, puts the focus on the heading, and does not open it when it is back', async () => {
      const { actor, calls, routes } = open(RESULT_URL);
      await resultShown();
      expect(told()).not.toContain(GONE);
      await actor.click(cell('Câu 1, 75 phần trăm sai'));
      // The cell that opened the window is still there: the focus goes to the heading all the same.
      await actor.click(openWindow().getByRole('button', { name: 'Sau' }));
      routes[RESULT_API] = without('q-2');
      await reload(calls);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.getByRole('heading', { name: 'Câu nào lớp hay sai' })).toHaveFocus();
      expect(told()).toContain(GONE);

      routes[RESULT_API] = quiz;
      await reload(calls);
      expect(await screen.findByRole('button', { name: 'Câu 2, 25 phần trăm sai' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await actor.click(cell('Câu 1, 75 phần trăm sai'));
      expect(told()).not.toContain(GONE);
      await actor.keyboard('{Escape}');
      await waitFor(() => expect(cell('Câu 1, 75 phần trăm sai')).toHaveFocus());
      expect(told()).not.toContain(GONE);
    });

    it('says so also when a new quiz that nobody has done took its place', async () => {
      const { actor, calls, routes } = open(RESULT_URL);
      await resultShown();
      await actor.click(cell('Câu 1, 75 phần trăm sai'));
      routes[RESULT_API] = { ...quiz, attempted: [], attemptedLearners: 0, passages: [], questions: [question('q-9', { wrongPercent: null })] };
      await reload(calls);
      expect(await screen.findByText('Chưa ai làm bài này.')).toBeInTheDocument();
      await waitFor(() => expect(told()).toContain(GONE));
      expect(screen.getByRole('heading', { name: 'Đọc hiểu' })).toHaveFocus();
    });

    it('leaves the focus on the title when the whole quiz is gone, whose message is enough', async () => {
      const { actor, calls, routes } = open(RESULT_URL);
      await resultShown();
      await actor.click(cell('Câu 1, 75 phần trăm sai'));
      routes[RESULT_API] = failure(404);
      await reload(calls);
      expect(await screen.findByText(/Bài này không còn trong khóa, hoặc không còn quiz/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Đọc hiểu' })).toHaveFocus();
      expect(screen.queryByText(GONE)).not.toBeInTheDocument();

      routes[RESULT_API] = quiz;
      await reload(calls);
      await resultShown();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByText(GONE)).not.toBeInTheDocument();
    });
  });

  it('has nothing to press when nobody is wrong', async () => {
    open(RESULT_URL, { [RESULT_API]: { ...quiz, passages: [], questions: [question('q-1')] } });
    await resultShown();
    expect(screen.getByText('Chưa ai sai câu nào')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sai nhiều nhất/ })).not.toBeInTheDocument();
  });

  it('shows who is left when nobody has done it, and no questions', async () => {
    open(RESULT_URL, {
      [RESULT_API]: {
        ...quiz, attempted: [], attemptedLearners: 0, passedLearners: 0, averageScorePercent: null, highestScorePercent: null,
        lowestScorePercent: null, learnerCount: 2, questions: [question('q-1', { answeredLearners: 0, wrongPercent: null })],
      },
    });
    expect(await screen.findByText('Chưa ai làm bài này.')).toBeInTheDocument();
    expect(screen.getByText(/^Chưa làm \(2\):/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Câu nào lớp hay sai' })).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveTextContent('null');
  });

  it('says so in an empty class', async () => {
    open(RESULT_URL, { [RESULT_API]: { ...quiz, learnerCount: 0, attempted: [], notAttempted: [], attemptedLearners: 0 } });
    expect(await screen.findByText(/Lớp chưa có người học nào/)).toBeInTheDocument();
  });

  it('says when only a part of a big class is listed, and still counts all of it', async () => {
    open(RESULT_URL, { [RESULT_API]: { ...quiz, learnerCount: 700, attemptedLearners: 600 } });
    expect(await screen.findByText(/Đang hiện 4\/600 người, theo thứ tự ghi danh/)).toBeInTheDocument();
    expect(screen.getByText(/^Chưa làm \(100\):/).parentElement).toHaveTextContent('Em, Giang và 98 người khác');
  });

  it('says when the lesson has no quiz any more, with the way back', async () => {
    const { actor } = open(RESULT_URL, { [RESULT_API]: failure(404) });
    expect(await screen.findByText(/Bài này không còn trong khóa, hoặc không còn quiz/)).toBeInTheDocument();
    await actor.click(screen.getByRole('link', { name: 'Mọi bài tập' }));
    expect(await screen.findByRole('link', { name: 'Nghe' })).toBeInTheDocument();
  });

  it('offers to try again after an error', async () => {
    const { actor, routes } = open(RESULT_URL, { [RESULT_API]: () => Promise.reject(new TypeError('Failed to fetch')) });
    // The query tries again by itself first.
    const again = await screen.findByRole('button', { name: 'Tải lại' }, { timeout: 4000 });
    routes[RESULT_API] = quiz;
    await actor.click(again);
    expect(await resultShown()).toBeInTheDocument();
  });
});

describe('An attempt opened from the results of an exercise', () => {
  it('goes through those who did it, in the order of the list, and back to it with one Back', async () => {
    const { actor, calls } = open(LIST_URL);
    await actor.click(await screen.findByRole('link', { name: 'Đọc hiểu' }));
    await resultShown();
    await actor.selectOptions(screen.getByRole('combobox', { name: 'Sắp xếp học viên' }), 'Điểm cao trước');
    await actor.click(screen.getByRole('link', { name: 'Dat' }));

    await attemptShown(100);
    expect(address()).toBe(`${learnerUrl('Dat')}?lesson=l-1&from=exercises&sort=high`);
    expect(openTab()).toEqual(['Bài tập']);
    expect(await screen.findByRole('button', { name: 'Người trước' })).toHaveAttribute('aria-disabled', 'true');
    for (const [name, percent] of [['Chi', 75], ['An', 50], ['Binh', 25]] as const) {
      await actor.click(screen.getByRole('button', { name: 'Người sau' }));
      await attemptShown(percent);
      expect(address()).toBe(`${learnerUrl(name)}?lesson=l-1&from=exercises&sort=high`);
    }
    expect(screen.getByRole('button', { name: 'Người sau' })).toHaveAttribute('aria-disabled', 'true');
    expect(calls.some((c) => c.path === `${API}/learners`)).toBe(false);

    await actor.click(screen.getByRole('link', { name: 'Về kết quả của bài' }));
    await resultShown();
    expect(address()).toBe(`${RESULT_URL}?sort=high`);
    expect(takers()[0]).toBe('Dat');
    act(() => window.history.back());
    expect(await screen.findByRole('link', { name: 'Nghe' })).toBeInTheDocument();
  });

  it('stays the same after a reload, also the way back', async () => {
    const { actor } = open(`${learnerUrl('An')}?lesson=l-1&from=exercises&sort=recent`);
    await attemptShown(50);
    expect(openTab()).toEqual(['Bài tập']);
    await actor.click(await screen.findByRole('button', { name: 'Người sau' }));
    await attemptShown(100);
    expect(window.location.pathname).toBe(learnerUrl('Dat'));

    await actor.click(screen.getByRole('link', { name: 'Về kết quả của bài' }));
    await resultShown();
    expect(address()).toBe(`${RESULT_URL}?sort=recent`);
  });

  it.each([
    [false, 'Bài này không có quiz.'],
    [true, 'An chưa làm bài này.'],
  ])('is not there, and says why (the lesson has a quiz: %s)', async (hasQuiz, message) => {
    const progress = progressOf(quiz.attempted[3]);
    const lessons = progress.lessons.map((lesson) => ({ ...lesson, hasQuiz, latestAttemptId: null, latestAttemptAt: null, attemptCount: 0 }));
    open(`${learnerUrl('An')}?lesson=l-1`, { [`GET ${API}/learners/id-An`]: { ...progress, lessons } });
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('is an attempt of the learners tab without the mark in the address', async () => {
    open(`${learnerUrl('An')}?lesson=l-1`);
    await attemptShown(50);
    expect(openTab()).toEqual(['Học viên']);
    expect(screen.getByRole('link', { name: 'Về trang của người học' })).toBeInTheDocument();
  });
});

describe('How much of each chapter the class got right', () => {
  it('is on the learners tab', async () => {
    open('/manage/courses/c-1/learners');
    const region = within(await screen.findByRole('region', { name: 'Tỉ lệ đúng theo chương' }));
    const [row, ...others] = await region.findAllByRole('listitem');
    expect(others).toHaveLength(0);
    expect(row).toHaveTextContent('Chương 1');
    expect(row).toHaveTextContent('62% 25/40 câu đúng');
  });

  it('says when nobody has done a quiz', async () => {
    open('/manage/courses/c-1/learners', { [`GET ${API}/quizzes`]: { ...quizzes, chapters: [] } });
    expect(await screen.findByText(/Khi có người làm quiz, tỉ lệ đúng/)).toBeInTheDocument();
  });
});
