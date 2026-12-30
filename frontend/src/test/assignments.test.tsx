// LỊCH SỬ THAY ĐỔI
// 2026-12-30: ca lỗi của lượt sửa: danh sách bài chưa tải xong, người đã rời lớp, tải bản mới lỗi, focus, nháp đề
// 2026-12-29: tạo file, bài về nhà phía người dạy: tab Bài tập, form giao và sửa, theo dõi, gia hạn, thu hồi, soạn đề, xem bài làm

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { quizFormDraftKey } from '@/lib/authorDraft';
import { findDueProblem, toDueAt, toDueInput } from '@/lib/dueTime';
import { toQuizBase, toQuizForm } from '@/lib/quizForm';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRoute } from '@/test/fakeApi';
import type {
  Assignment,
  AssignmentLearner,
  AssignmentResults,
  AssignmentSummary,
  CourseDetail,
  CourseQuizzes,
  ManageQuiz,
  UpsertAssignmentInput,
} from '@/types/api';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// By the clock of this device, wherever the tests run. A Monday.
const START = new Date(2026, 11, 28, 8, 0).getTime();
const at = (ms: number) => new Date(START + ms).toISOString();
const evening = (day: number, month = 11, year = 2026) => new Date(year, month, day, 21, 0);

const course: CourseDetail = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Miz', slug: 'hsk', title: 'Khóa HSK', description: '', level: 'Beginner',
  languageCode: null, languageName: null, track: null, status: 'Published', orderIndex: 1, chapterCount: 1, lessonCount: 2,
  completedLessons: 0, progressPercent: 0,
  chapters: [{
    id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1,
    lessons: ['l-1', 'l-2'].map((id) => ({ id, chapterId: 'ch-1', title: `Bài ${id}`, orderIndex: 1, isCompleted: false })),
  }],
};
const quizzes: CourseQuizzes = {
  learnerCount: 3, chapters: [],
  quizzes: [{
    lessonId: 'l-1', title: 'Đọc hiểu', chapterId: 'ch-1', chapterTitle: 'Chương 1', attemptedLearners: 0, passedLearners: 0,
    averageScorePercent: null, lastSubmittedAt: null,
  }],
};
const manageQuiz: ManageQuiz = {
  id: 'z-1', version: 4, passPercent: 60, timeLimitMinutes: 15, passages: [],
  questions: [{
    id: 'q-1', type: 'TypedAnswer', prompt: 'Đề', audioText: null, options: [], answers: ['a'], explanation: null, wordText: null, passageId: null,
  }],
} as unknown as ManageQuiz;

const item = (id: string, extra: Partial<AssignmentSummary> = {}): AssignmentSummary => ({
  id, title: `Bài ${id}`, dueAt: at(2 * DAY + HOUR), assignedAt: at(-DAY), isForWholeClass: true, questionCount: 5, timeLimitMinutes: null,
  learnerCount: 7, submittedLearners: 3, lateLearners: 0, overdueLearners: 0, averageScorePercent: 70, learnersWithAttempts: 3, ...extra,
});
const assignment = (extra: Partial<Assignment> = {}): Assignment => ({
  id: 'a-1', courseId: 'c-1', title: 'Đọc hiểu', note: null, dueAt: '2026-12-30T14:00:07.123Z', maxAttempts: 2, allowLate: false,
  showAnswersAfterDue: false, isForWholeClass: true, learnerIds: [], assignedAt: at(-DAY), version: 3, questionCount: 5, passPercent: 60,
  timeLimitMinutes: null, learnersWithAttempts: 4, ...extra,
});
const learner = (name: string, extra: Partial<AssignmentLearner> = {}): AssignmentLearner => ({
  userId: `id-${name}`, displayName: name, email: `${name}@example.test`, dueAt: at(DAY), hasOwnDueAt: false, status: 'Waiting',
  attemptCount: 0, latestAttemptId: null, submittedAt: null, scorePercent: null, passed: null, ...extra,
});
const done = (name: string, extra: Partial<AssignmentLearner> = {}) =>
  learner(name, { status: 'OnTime', attemptCount: 1, latestAttemptId: `t-${name}`, submittedAt: at(-HOUR), scorePercent: 80, passed: true, ...extra });
const results = (extra: Partial<AssignmentResults> = {}): AssignmentResults => ({
  language: null, learnerCount: 4, submittedLearners: 2, lateLearners: 1, overdueLearners: 1, passedLearners: 2,
  averageScorePercent: 80, highestScorePercent: 80, lowestScorePercent: 80, joinedAfterDue: [], questions: [], passages: [],
  learners: [learner('An', { status: 'Overdue', dueAt: at(-DAY), hasOwnDueAt: true }), learner('Binh'), done('Chi', { status: 'Late' }), done('Dat')],
  ...extra,
});
const classOf = (names: string[]) => ({
  total: names.length,
  learners: names.map((name) => ({
    userId: `id-${name}`, displayName: name, email: `${name}@example.test`, enrolledAt: at(-DAY), completedLessons: 0, totalLessons: 2,
    progressPercent: 0, lastActivityAt: null, weakWordCount: 0, weakQuestionCount: 0,
  })),
});
const refuse = (status: number, detail = 'Máy chủ từ chối.') => () => new Response(JSON.stringify({ detail }), { status });

const EXERCISES = '/manage/courses/c-1/exercises';
const PAGE = `${EXERCISES}/homework/a-1`;
const LIST = 'GET /api/manage/courses/c-1/assignments';
const CREATE = 'POST /api/manage/courses/c-1/assignments';
const ONE = 'GET /api/manage/assignments/a-1';
const SAVE = 'PUT /api/manage/assignments/a-1';
const RESULTS = 'GET /api/manage/assignments/a-1/results';

function open(path: string, routes: Record<string, FakeRoute> = {}) {
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Miz', role: 'Author', createdAt: at(-DAY) },
    'GET /api/languages': [],
    'GET /api/manage/courses': [course],
    'GET /api/manage/courses/c-1': course,
    'GET /api/manage/courses/c-1/quizzes': quizzes,
    'GET /api/manage/courses/c-1/learners': classOf(['An', 'Binh', 'Chi']),
    'GET /api/manage/lessons/l-1/quiz': manageQuiz,
    [LIST]: [item('a-1')], [ONE]: assignment(), [RESULTS]: results(),
    [CREATE]: ({ body }: { body: unknown }) =>
      assignment({ title: (body as UpsertAssignmentInput).title, assignedAt: (body as UpsertAssignmentInput).sourceLessonId ? at(0) : null }),
    [SAVE]: assignment({ version: 4 }),
    ...routes,
  });
  window.history.pushState({}, '', path);
  render(<App />);
  const sent = (route: string) => calls.filter(({ method, path: called }) => `${method} ${called}` === route).map(({ body }) => body);
  return { sent };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const field = (name: string) => screen.findByLabelText(name);
const fill = async (name: string, value: string) => fireEvent.change(await field(name), { target: { value } });
const pick = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }));
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Before the page is drawn again, so the button is not locked yet. */
const pressTwice = (element: HTMLElement) =>
  act(() => {
    element.click();
    element.click();
  });
const goTo = (path: string) =>
  act(() => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
const chooseQuiz = async () => {
  await screen.findByRole('option', { name: 'Đọc hiểu' });
  await fill('Làm bài gì', 'l-1');
};

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  // App keeps one query cache for the whole file, see exercises.test.tsx.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('The due time in a form', () => {
  it('goes to UTC, and back to exactly what the API sent when it was not touched', () => {
    const stored = '2026-12-30T14:00:07.123Z';
    const shown = toDueInput(new Date(stored));
    expect(toDueAt(shown, stored)).toBe(stored);
    expect(toDueAt(toDueInput(evening(31)), stored)).toBe(evening(31).toISOString());
  });

  it('must lie ahead, at most 366 days, unless it is the old one', () => {
    const past = toDueInput(evening(27));
    expect(findDueProblem(past)).toBe('Hạn nộp phải sau thời điểm hiện tại.');
    expect(findDueProblem(past, evening(27).toISOString())).toBeNull();
    expect(findDueProblem('')).toBe('Hãy chọn ngày và giờ nộp.');
    expect(findDueProblem(toDueInput(new Date(START + 366 * DAY)))).toBeNull();
    expect(findDueProblem(toDueInput(new Date(START + 366 * DAY + 60_000)))).toBe('Hạn nộp không được cách hôm nay quá 366 ngày.');
  });
});

describe('Homework in the exercises tab', () => {
  const group = async () => within(await screen.findByRole('region', { name: 'Bài về nhà' }));

  it('comes before the chapters: waiting ones by due time, then drafts, then what is over', async () => {
    open(EXERCISES, {
      [LIST]: [
        item('over', { dueAt: at(-2 * DAY), submittedLearners: 5, overdueLearners: 2 }),
        item('draft', { assignedAt: null, learnerCount: 0, submittedLearners: 0, averageScorePercent: null, questionCount: 0 }),
        item('later', { dueAt: at(5 * DAY) }),
        item('soon', { lateLearners: 1, isForWholeClass: false }),
      ],
    });
    const rows = (await group()).getAllByRole('listitem');
    expect(rows.map((row) => within(row).getAllByRole('link')[0].textContent)).toEqual(['Bài soon', 'Bài later', 'Bài draft', 'Bài over']);
    expect(rows[0]).toHaveTextContent('5 câu · 7 người được chọn');
    expect(rows[0]).toHaveTextContent('Còn 2 ngày · Hạn: 09:00 Thứ Tư, 30/12');
    expect(rows[0]).toHaveTextContent('3/7 đã nộp');
    expect(rows[0]).toHaveTextContent('1 nộp trễ');
    expect(rows[2]).toHaveTextContent('Nháp');
    expect(rows[2]).toHaveTextContent('Chưa có đề');
    expect(rows[2]).not.toHaveTextContent('đã nộp');
    expect(rows[3]).toHaveTextContent('Đã qua hạn · ');
    expect(rows[3]).toHaveTextContent('2 quá hạn, chưa nộp');
    expect(await screen.findByRole('link', { name: /^Giao bài này/ })).toHaveAttribute('href', `${EXERCISES}/new?lesson=l-1`);
  });

  it('can be filtered', async () => {
    open(EXERCISES, { [LIST]: [item('open'), item('over', { dueAt: at(-DAY), submittedLearners: 7 })] });
    await group();
    const names = () => screen.queryAllByRole('listitem').map((row) => within(row).queryAllByRole('link')[0]?.textContent).filter((n) => /^(Bài o|Đọc)/.test(n ?? ''));
    await fill('Hiện bài nào', 'homework');
    expect(names()).toEqual(['Bài open', 'Bài over']);
    await fill('Hiện bài nào', 'waiting');
    expect(names()).toEqual(['Bài open']);
    expect(screen.getByText('Hiện 1/3 bài')).toBeInTheDocument();
    await fill('Hiện bài nào', 'lessons');
    expect(names()).toEqual(['Đọc hiểu']);
    expect(window.location.search).toBe('?state=lessons');
  });

  it('is left out with an older API, and nothing can be given', async () => {
    open(EXERCISES, { [LIST]: refuse(404) });
    expect(await screen.findByRole('link', { name: 'Đọc hiểu' })).toBeInTheDocument();
    await pass(1000);
    expect(screen.queryByRole('link', { name: /Giao bài/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when it fails, and still shows the quizzes', async () => {
    open(EXERCISES, { [LIST]: refuse(400, 'Hỏng rồi.') });
    expect(await screen.findByText('Hỏng rồi.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Đọc hiểu' })).toBeInTheDocument();
  });

  it('can be given in a course without a quiz and without learners', async () => {
    open(EXERCISES, { [LIST]: [], 'GET /api/manage/courses/c-1/quizzes': { learnerCount: 0, quizzes: [], chapters: [] } });
    expect(await screen.findByRole('link', { name: 'Giao bài' })).toHaveAttribute('href', `${EXERCISES}/new`);
    expect(screen.getByText(/hoặc bấm "Giao bài" để soạn đề riêng/)).toBeInTheDocument();
  });
});

describe('Giving homework', () => {
  it('copies the quiz in the address, and gives it once on a double click', async () => {
    const page = open(`${EXERCISES}/new?lesson=l-1`);
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    fireEvent.click(button('Tối mai'));
    await fill('Lời dặn (không bắt buộc)', ' Làm kỹ ');
    const give = button('Giao bài');
    pressTwice(give);
    expect(await screen.findByText('Đã giao bài "Đọc hiểu".')).toBeInTheDocument();
    expect(page.sent(CREATE)).toEqual([{
      title: 'Đọc hiểu', note: 'Làm kỹ', dueAt: evening(29).toISOString(), maxAttempts: 1, allowLate: true, showAnswersAfterDue: false,
      isForWholeClass: true, sourceLessonId: 'l-1',
    }]);
    await waitFor(() => expect(window.location.pathname).toBe(PAGE));
  });

  it('has quick choices at 21:00', async () => {
    open(`${EXERCISES}/new`);
    const due = async () => ((await field('Hạn nộp')) as HTMLInputElement).value;
    expect(await due()).toBe('2026-12-31T21:00');
    for (const [name, value] of [['Tối mai', '2026-12-29T21:00'], ['3 ngày nữa', '2026-12-31T21:00'], ['Chủ nhật', '2027-01-03T21:00'], ['1 tuần nữa', '2027-01-04T21:00']]) {
      click(name);
      expect(await due()).toBe(value);
    }
  });

  it('keeps the chosen quiz in the address without asking about what was typed', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    open(`${EXERCISES}/new`);
    await fill('Lời dặn (không bắt buộc)', 'Làm kỹ');
    await chooseQuiz();
    expect(window.location.search).toBe('?lesson=l-1');
    expect(confirm).not.toHaveBeenCalled();
    expect(await field('Lời dặn (không bắt buộc)')).toHaveValue('Làm kỹ');
    fireEvent.click(screen.getByRole('link', { name: 'Hủy' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe(`${EXERCISES}/new`);
  });

  it('says what is missing and what is wrong before asking the API', async () => {
    const page = open(`${EXERCISES}/new`);
    await fill('Hạn nộp', toDueInput(new Date(START - HOUR)));
    expect(await screen.findByText('Hạn nộp phải sau thời điểm hiện tại.')).toBeInTheDocument();
    pick(/Chọn từng người/);
    click('Giao bài');
    const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent);
    expect(alerts).toContain(
      'Hãy chọn làm bài gì. Hãy nhập tên bài. Hãy chọn ít nhất một người. Hạn nộp phải sau thời điểm hiện tại.'
    );
    expect(page.sent(CREATE)).toEqual([]);
    expect(await field('Hạn nộp')).toHaveAttribute('max', toDueInput(new Date(START + 366 * DAY)));
  });

  it('is for the people who were chosen', async () => {
    const page = open(`${EXERCISES}/new?lesson=l-1`);
    await screen.findByRole('option', { name: 'Đọc hiểu' });
    pick(/Chọn từng người/);
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Chi/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^An/ }));
    expect(screen.getByText('Đã chọn 2 người')).toBeInTheDocument();
    click('Giao bài');
    await waitFor(() => expect(page.sent(CREATE)).toHaveLength(1));
    expect(page.sent(CREATE)[0]).toMatchObject({ isForWholeClass: false, learnerIds: ['id-An', 'id-Chi'] });
  });

  it('warns about answers that can be seen too early', async () => {
    open(`${EXERCISES}/new?lesson=l-1`);
    await screen.findByRole('option', { name: 'Đọc hiểu' });
    const again = /xem đáp án xong vẫn làm lại được/;
    const inChapter = 'Học viên vẫn làm được quiz này trong chương và xem đáp án ở đó. Muốn giấu hẳn thì soạn đề riêng.';
    expect(screen.queryByText(again)).not.toBeInTheDocument();
    await fill('Số lần làm', '2');
    expect(screen.getByText(again)).toBeInTheDocument();
    pick(/Sau hạn nộp/);
    expect(screen.queryByText(again)).not.toBeInTheDocument();
    expect(screen.getByText(inChapter)).toBeInTheDocument();
    await fill('Làm bài gì', 'own');
    expect(screen.queryByText(inChapter)).not.toBeInTheDocument();
  });

  it('shows what the learners will see', async () => {
    open(`${EXERCISES}/new?lesson=l-1`);
    const preview = within(await screen.findByRole('region', { name: 'Học viên sẽ thấy' }));
    expect(await preview.findByText('1 câu, đạt từ 60%')).toBeInTheDocument();
    expect(preview.getByText('15 phút, tính từ lúc bắt đầu')).toBeInTheDocument();
    pick(/Sau hạn nộp/);
    expect(preview.getByText('Mở lúc 21:02 Thứ Năm, 31/12')).toBeInTheDocument();
  });

  it('with own questions saves a draft and opens the editor', async () => {
    const page = open(`${EXERCISES}/new`, { [ONE]: assignment({ assignedAt: null, questionCount: 0 }) });
    await screen.findByRole('option', { name: 'Đọc hiểu' });
    await fill('Làm bài gì', 'own');
    await fill('Tên bài', 'Đề của tôi');
    click('Lưu nháp và soạn đề');
    await waitFor(() => expect(window.location.pathname).toBe('/manage/courses/c-1/homework/a-1/quiz'));
    expect(page.sent(CREATE)[0]).not.toHaveProperty('sourceLessonId');
    expect(await screen.findByRole('button', { name: 'Lưu đề' })).toBeInTheDocument();
  });

  it('finds out that it was given after all when the answer got lost', async () => {
    let isSaved = false;
    const page = open(`${EXERCISES}/new?lesson=l-1`, {
      [LIST]: () => (isSaved ? [item('a-0'), item('a-1', { title: 'Đọc hiểu', dueAt: evening(31).toISOString() })] : [item('a-0')]),
      [CREATE]: () => {
        isSaved = true;
        throw new TypeError('Failed to fetch');
      },
    });
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    await pass(500);
    click('Giao bài');
    expect(await screen.findByRole('link', { name: 'Mở bài vừa lưu' })).toHaveAttribute('href', PAGE);
    expect(button('Giao bài')).toBeDisabled();
    expect(page.sent(CREATE)).toHaveLength(1);
  });

  it('can be tried again when it was not', async () => {
    const page = open(`${EXERCISES}/new?lesson=l-1`, { [CREATE]: () => { throw new TypeError('Failed to fetch'); } });
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    await pass(500);
    click('Giao bài');
    await waitFor(() => expect(page.sent(CREATE)).toHaveLength(1));
    await waitFor(() => expect(button('Giao bài')).toBeEnabled());
    expect(screen.queryByRole('link', { name: 'Mở bài vừa lưu' })).not.toBeInTheDocument();
  });
});

describe('When the answer got lost and it is not known which assignments were there before', () => {
  const lost = () => {
    throw new TypeError('Failed to fetch');
  };
  const old = item('a-old', { title: 'Đọc hiểu', dueAt: evening(31).toISOString() });
  const WARNING = /Không chắc bài đã được lưu. Hãy xem danh sách bài tập trước khi giao lại\./;

  it.each<[string, (settle: Promise<void>) => unknown]>([
    ['was still loading', (settle) => settle.then(() => [old])],
    ['could not be loaded', () => refuse(400)()],
  ])('does not take an old one for the new one: the list %s', async (_, first) => {
    let settle!: () => void;
    const settled = new Promise<void>((resolve) => (settle = resolve));
    let count = 0;
    const page = open(`${EXERCISES}/new?lesson=l-1`, { [LIST]: () => (count++ === 0 ? first(settled) : [old]), [CREATE]: lost });
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    await pass(500);
    click('Giao bài');
    await waitFor(() => expect(page.sent(CREATE)).toHaveLength(1));
    await act(async () => settle());
    const warning = await screen.findByText(WARNING);
    expect(within(warning).getByRole('link', { name: 'Xem danh sách bài tập' })).toHaveAttribute('href', EXERCISES);
    await waitFor(() => expect(button('Giao bài')).toBeEnabled());
    expect(screen.queryByRole('link', { name: 'Mở bài vừa lưu' })).not.toBeInTheDocument();
  });

  it('does not trust a list from earlier that is just being loaded again', async () => {
    let list: () => unknown = () => [];
    const page = open(EXERCISES, { [LIST]: () => list(), [CREATE]: lost });
    await waitFor(() => expect(page.sent(LIST)).toHaveLength(1));
    await pass(15_000);
    let finish!: (value: AssignmentSummary[]) => void;
    list = () => new Promise((resolve) => (finish = resolve));
    goTo(`${EXERCISES}/new?lesson=l-1`);
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    await waitFor(() => expect(page.sent(LIST)).toHaveLength(2));
    const finishFirst = finish;
    click('Giao bài');
    await waitFor(() => expect(page.sent(LIST)).toHaveLength(3));
    await act(async () => (finishFirst([old]), finish([old])));
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mở bài vừa lưu' })).not.toBeInTheDocument();
  });

  it('says nothing about it when the API has refused', async () => {
    open(`${EXERCISES}/new?lesson=l-1`, { [LIST]: refuse(400), [CREATE]: refuse(400, 'Hạn nộp sai.') });
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Đọc hiểu'));
    click('Giao bài');
    expect((await screen.findAllByText('Hạn nộp sai.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });
});

describe('When someone who was chosen has left the class', () => {
  const CLASS = 'GET /api/manage/courses/c-1/learners';
  const forTwo = (extra: Partial<Assignment> = {}) => assignment({ isForWholeClass: false, learnerIds: ['id-An', 'id-Binh'], ...extra });
  const refusal = 'Có người không còn trong lớp. Vui lòng chọn lại học viên.';
  const comeBack = async () => {
    await pass(2 * 60_000);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
  };

  it('says so, does not save, and takes them off only when told to', async () => {
    let names = ['An', 'Binh'];
    const page = open(`${PAGE}/edit`, { [ONE]: forTwo(), [CLASS]: () => classOf(names) });
    expect(await screen.findByRole('checkbox', { name: /^Binh/ })).toBeChecked();
    expect(screen.getByText('Đã chọn 2 người')).toBeInTheDocument();
    expect(screen.queryByText(/không còn trong lớp/)).not.toBeInTheDocument();
    names = ['An'];
    await comeBack();
    expect(await screen.findByText('1 người đã chọn không còn trong lớp.')).toBeInTheDocument();
    expect(screen.getByText('Đã chọn 1 người')).toBeInTheDocument();

    click('Lưu thay đổi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Có người đã chọn không còn trong lớp');
    expect(page.sent(SAVE)).toEqual([]);

    click('Bỏ khỏi danh sách');
    expect(screen.queryByText(/không còn trong lớp/)).not.toBeInTheDocument();
    expect(screen.getByText('Đã chọn 1 người')).toHaveFocus();
    click('Lưu thay đổi');
    await waitFor(() => expect(page.sent(SAVE)).toHaveLength(1));
    expect(page.sent(SAVE)[0]).toMatchObject({ learnerIds: ['id-An'] });
  });

  it('finds out from the refusal of the API, also when nobody is left', async () => {
    let names = ['An', 'Binh'];
    const page = open(`${PAGE}/edit`, { [ONE]: forTwo(), [CLASS]: () => classOf(names), [SAVE]: refuse(400, refusal) });
    await screen.findByRole('checkbox', { name: /^Binh/ });
    names = [];
    click('Lưu thay đổi');
    expect(await screen.findByText('2 người đã chọn không còn trong lớp.')).toBeInTheDocument();
    expect(screen.getByText('Đã chọn 0 người')).toBeInTheDocument();
    expect(page.sent(CLASS)).toHaveLength(2);
    click('Bỏ khỏi danh sách');
    click('Lưu thay đổi');
    expect(await screen.findByText(/Hãy chọn ít nhất một người\./)).toBeInTheDocument();
    expect(page.sent(SAVE)).toHaveLength(1);
  });

  it('does not go by a list from earlier that is just being loaded again', async () => {
    let list: () => unknown = () => classOf(['An']);
    let chosen = ['id-An'];
    const page = open(`${PAGE}/edit`, { [ONE]: () => forTwo({ learnerIds: chosen }), [CLASS]: () => list() });
    await screen.findByRole('checkbox', { name: /^An/ });
    goTo(EXERCISES);
    await pass(15_000);
    // Meanwhile Binh has joined and was chosen in another tab.
    chosen = ['id-An', 'id-Binh'];
    let finish!: (value: unknown) => void;
    list = () => new Promise((resolve) => (finish = resolve));
    goTo(`${PAGE}/edit`);
    await screen.findByText('Đã chọn 2 người');
    await waitFor(() => expect(page.sent(CLASS)).toHaveLength(2));
    expect(screen.queryByText(/không còn trong lớp/)).not.toBeInTheDocument();
    await act(async () => finish(classOf(['An', 'Binh'])));
    expect(await screen.findByRole('checkbox', { name: /^Binh/ })).toBeChecked();
    expect(screen.queryByText(/không còn trong lớp/)).not.toBeInTheDocument();
  });

  it('does not guess when the API has not listed the whole class', async () => {
    const page = open(`${PAGE}/edit`, { [ONE]: forTwo(), [CLASS]: { ...classOf(['An']), total: 501 } });
    await screen.findByRole('checkbox', { name: /^An/ });
    expect(screen.getByText('Đã chọn 2 người')).toBeInTheDocument();
    expect(screen.queryByText(/không còn trong lớp/)).not.toBeInTheDocument();
    click('Lưu thay đổi');
    await waitFor(() => expect(page.sent(SAVE)).toHaveLength(1));
  });

  it('does not hold up an assignment that is for the whole class now', async () => {
    const page = open(`${PAGE}/edit`, { [ONE]: forTwo(), [CLASS]: classOf(['An']) });
    await screen.findByText('1 người đã chọn không còn trong lớp.');
    pick(/^Cả lớp/);
    click('Lưu thay đổi');
    await waitFor(() => expect(page.sent(SAVE)).toHaveLength(1));
  });
});

describe('Changing it', () => {
  it('says that it is loading while an old copy is brought up to date', async () => {
    let answer: () => unknown = () => assignment();
    open(PAGE, { [ONE]: () => answer() });
    const edit = await screen.findByRole('link', { name: 'Sửa' });
    await pass(15_000);
    let finish!: (value: Assignment) => void;
    answer = () => new Promise<Assignment>((resolve) => (finish = resolve));
    fireEvent.click(edit);
    expect(await screen.findByText('Đang tải bài tập...')).toBeInTheDocument();
    await act(async () => finish(assignment({ title: 'Bản mới' })));
    expect(await field('Tên bài')).toHaveValue('Bản mới');
  });

  it('keeps what was typed, and still asks, when the newer version cannot be loaded', async () => {
    let isBroken = false;
    open(`${PAGE}/edit`, {
      [ONE]: () => (isBroken ? refuse(400, 'Máy chủ đang bận.')() : assignment()),
      [SAVE]: refuse(409, 'Bài tập vừa được sửa ở nơi khác.'),
    });
    await fill('Tên bài', 'Tên của tôi');
    click('Lưu thay đổi');
    const reload = await screen.findByRole('button', { name: 'Bỏ phần vừa sửa, tải bản mới' });
    isBroken = true;
    fireEvent.click(reload);
    expect(await screen.findByText('Máy chủ đang bận.')).toBeInTheDocument();
    expect(await field('Tên bài')).toHaveValue('Tên của tôi');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('link', { name: 'Hủy' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe(`${PAGE}/edit`);
  });

  it('sends the due time back as it came when that was not touched, with the version', async () => {
    const page = open(`${PAGE}/edit`);
    await fill('Tên bài', 'Tên mới');
    click('Lưu thay đổi');
    await waitFor(() => expect(window.location.pathname).toBe(PAGE));
    expect(page.sent(SAVE)).toEqual([{
      title: 'Tên mới', note: null, dueAt: '2026-12-30T14:00:07.123Z', maxAttempts: 2, allowLate: false, showAnswersAfterDue: false,
      isForWholeClass: true, version: 3,
    }]);
  });

  it('warns when a due time that has passed is moved and the answers were open', async () => {
    open(`${PAGE}/edit`, { [ONE]: assignment({ dueAt: at(-DAY), showAnswersAfterDue: true }) });
    await field('Hạn nộp');
    const warning = /Hạn cũ đã qua nên người đã nộp có thể đã xem đáp án/;
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    click('Tối mai');
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it('takes over the newer version after a conflict', async () => {
    let version = 3;
    const page = open(`${PAGE}/edit`, {
      [ONE]: () => assignment({ version, title: version === 3 ? 'Đọc hiểu' : 'Người khác sửa' }),
      [SAVE]: () => (version === 3 ? ((version = 5), refuse(409, 'Bài tập vừa được sửa ở nơi khác.')()) : assignment({ version: 6 })),
    });
    await fill('Tên bài', 'Tên của tôi');
    click('Lưu thay đổi');
    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ phần vừa sửa, tải bản mới' }));
    await waitFor(async () => expect(await field('Tên bài')).toHaveValue('Người khác sửa'));
    click('Lưu thay đổi');
    await waitFor(() => expect(page.sent(SAVE)).toHaveLength(2));
    expect(page.sent(SAVE)[1]).toMatchObject({ version: 5 });
  });
});

describe('Following it', () => {
  const rows = async () => within(await screen.findByRole('region', { name: /^Học viên được giao/ })).getAllByRole('listitem');

  it('shows the numbers, then everyone with their state', async () => {
    open(PAGE, { [RESULTS]: results({ joinedAfterDue: [{ userId: 'id-Em', displayName: 'Em', email: 'em@example.test' }] }) });
    const [an, binh, chi, dat, em] = await rows();
    expect(an).toHaveTextContent('Quá hạn, chưa nộp');
    expect(an).toHaveTextContent('Hạn riêng: 08:00 Chủ Nhật, 27/12');
    expect(within(an).queryByRole('link')).not.toBeInTheDocument();
    expect(binh).toHaveTextContent('Chưa nộp');
    expect(chi).toHaveTextContent('Nộp trễ');
    expect(dat).toHaveTextContent('Đúng hạn');
    expect(dat).toHaveTextContent('1 lần làm');
    expect(em).toHaveTextContent('Em');
    expect(screen.getByRole('list', { name: 'Tóm tắt' })).toHaveTextContent('Đã nộp 2/4 1 người nộp trễ');
    expect(screen.getByRole('heading', { name: 'Vào lớp sau hạn (1)' })).toBeInTheDocument();
  });

  it('does not say that everyone is done in a class without learners', async () => {
    open(PAGE, { [RESULTS]: results({ learnerCount: 0, submittedLearners: 0, lateLearners: 0, overdueLearners: 0, learners: [] }) });
    expect(await screen.findByText('Lớp chưa có người học nào. Ai vào lớp trước hạn nộp sẽ thấy bài này.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Tóm tắt' })).toHaveTextContent('Chưa nộp 0 Chưa giao cho ai');
  });

  it('goes to the heading of the list when someone who joined later has moved into it', async () => {
    const DUE = 'PUT /api/manage/assignments/a-1/learners/id-Em/due';
    let isExtended = false;
    open(PAGE, {
      [RESULTS]: () =>
        isExtended ? results({ learners: [learner('Em', { hasOwnDueAt: true })] }) : results({ joinedAfterDue: [{ userId: 'id-Em', displayName: 'Em', email: 'em@example.test' }] }),
      [DUE]: () => void (isExtended = true),
    });
    await rows();
    const dialog = async () => {
      button('Gia hạn cho Em').focus();
      click('Gia hạn cho Em');
      return within(await screen.findByRole('dialog', { name: 'Gia hạn cho Em' }));
    };
    fireEvent.click((await dialog()).getByRole('button', { name: 'Hủy' }));
    expect(button('Gia hạn cho Em')).toHaveFocus();
    fireEvent.click((await dialog()).getByRole('button', { name: 'Lưu hạn riêng' }));
    await waitFor(() => expect(screen.queryByText(/^Vào lớp sau hạn/)).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: /^Học viên được giao/ })).toHaveFocus();
    // Now it is a row like any other, and stays.
    fireEvent.click((await dialog()).getByRole('button', { name: 'Lưu hạn riêng' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(button('Gia hạn cho Em')).toHaveFocus();
  });

  it('gives one learner more time, and takes it back', async () => {
    const DUE = '/api/manage/assignments/a-1/learners/id-An/due';
    const page = open(PAGE, { [`PUT ${DUE}`]: undefined, [`DELETE ${DUE}`]: undefined });
    await rows();
    const dialog = async () => {
      fireEvent.click(button('Gia hạn cho An'));
      return within(await screen.findByRole('dialog', { name: 'Gia hạn cho An' }));
    };
    fireEvent.click((await dialog()).getByRole('button', { name: 'Lưu hạn riêng' }));
    expect(await screen.findByText('Đã đặt hạn riêng cho An: 21:00 Thứ Ba, 29/12.')).toBeInTheDocument();
    expect(page.sent(`PUT ${DUE}`)).toEqual([{ dueAt: evening(29).toISOString() }]);
    await waitFor(() => expect(page.sent(RESULTS)).toHaveLength(2));
    fireEvent.click((await dialog()).getByRole('button', { name: 'Bỏ hạn riêng' }));
    expect(await screen.findByText('Đã bỏ hạn riêng của An.')).toBeInTheDocument();
    expect(page.sent(`DELETE ${DUE}`)).toHaveLength(1);
  });

  it.each([
    ['has seen the answers', { dueAt: at(-DAY) }, 2, /có thể đã xem đáp án/],
    ['has no attempt left', { dueAt: at(-DAY), attemptCount: 2 }, 2, /đã dùng hết số lần làm/],
    ['is still in time', {}, 2, null],
  ])('warns before giving more time to someone who %s', async (_, extra, maxAttempts, text) => {
    open(PAGE, { [ONE]: assignment({ showAnswersAfterDue: true, maxAttempts }), [RESULTS]: results({ learners: [done('Chi', extra)] }) });
    await rows();
    click('Gia hạn cho Chi');
    const dialog = within(await screen.findByRole('dialog'));
    if (text) expect(dialog.getByText(text)).toBeInTheDocument();
    else expect(dialog.queryByText(/Người này/)).not.toBeInTheDocument();
  });

  it('is taken back after a question that counts everyone whose work is lost', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const page = open(PAGE, { 'DELETE /api/manage/assignments/a-1': undefined });
    await rows();
    click('Thu hồi');
    // Two are in the list, four have submitted: the others have left the class.
    expect(confirm.mock.lastCall?.[0]).toBe(
      'Thu hồi bài "Đọc hiểu"? Bài làm của 4 người đã nộp sẽ bị xóa, không lấy lại được.'
    );
    expect(page.sent('DELETE /api/manage/assignments/a-1')).toHaveLength(0);
    click('Thu hồi');
    expect(await screen.findByText('Đã thu hồi bài "Đọc hiểu".')).toBeInTheDocument();
    expect(window.location.pathname).toBe(EXERCISES);
  });

  it('asks before the questions are changed once someone has submitted', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    open(PAGE);
    await rows();
    click('Sửa đề');
    expect(confirm.mock.lastCall?.[0]).toMatch(/^Đã có 4 người nộp bài\./);
    expect(window.location.pathname).toBe(PAGE);
  });

  it('gives a draft that has questions', async () => {
    let assignedAt: string | null = null;
    const ASSIGN = 'POST /api/manage/assignments/a-1/assign';
    const page = open(PAGE, {
      [ONE]: () => assignment({ assignedAt, dueAt: at(DAY) }),
      [ASSIGN]: () => assignment({ assignedAt: (assignedAt = at(0)) }),
    });
    const give = await screen.findByRole('button', { name: 'Giao bài' });
    expect(page.sent(RESULTS)).toHaveLength(0);
    pressTwice(give);
    expect(await screen.findByText('Đã giao bài "Đọc hiểu".')).toBeInTheDocument();
    await rows();
    expect(page.sent(ASSIGN)).toHaveLength(1);
  });

  it('cannot give a draft without questions', async () => {
    open(PAGE, { [ONE]: assignment({ assignedAt: null, questionCount: 0, dueAt: at(DAY) }) });
    expect(await screen.findByRole('button', { name: 'Giao bài' })).toBeDisabled();
    expect(button('Soạn đề')).toBeEnabled();
  });

  it('opens an attempt, goes to the next one of this list, and comes back here', async () => {
    const attempt = (name: string) => ({
      language: null, passages: [], answers: [],
      attempt: { id: `t-${name}`, lessonId: null, lessonTitle: 'Đọc hiểu', submittedAt: at(0), correctCount: 4, totalCount: 5, scorePercent: 80, passed: true, isLatest: true },
    });
    open(PAGE, Object.fromEntries(['Chi', 'Dat'].map((name) => [`GET /api/manage/courses/c-1/learners/id-${name}/attempts/t-${name}`, attempt(name)])));
    await rows();
    fireEvent.click(screen.getByRole('link', { name: 'Xem bài làm của Chi' }));
    expect(await screen.findByText(/Đúng 4\/5 câu/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bài tập', current: 'page' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Người trước' })).toHaveAttribute('aria-disabled', 'true');
    click('Người sau');
    expect(await screen.findByText('Dat')).toBeInTheDocument();
    expect(window.location.search).toBe('?attempt=t-Dat&from=homework&assignment=a-1');
    expect(button('Người sau')).toHaveAttribute('aria-disabled', 'true');
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Về kết quả của bài' })));
    await waitFor(() => expect(window.location.pathname).toBe(PAGE));
  });
});

describe('Its questions', () => {
  const EDITOR = '/manage/courses/c-1/homework/a-1/quiz';
  const QUIZ = 'GET /api/manage/assignments/a-1/quiz';
  const SAVE_QUIZ = 'PUT /api/manage/assignments/a-1/quiz';

  it('are edited with the quiz editor, without what needs a lesson, and lead back to the assignment', async () => {
    const page = open(EDITOR, { [QUIZ]: manageQuiz, [SAVE_QUIZ]: manageQuiz });
    fireEvent.click(await screen.findByRole('button', { name: /Thông tin chung/ }));
    expect(screen.queryByRole('button', { name: /Xóa quiz/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/từ danh sách từ|Sinh câu/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Word, Excel/ })).toBeInTheDocument();
    await fill('Ngưỡng đạt (%)', '70');
    click('Lưu đề');
    await waitFor(() => expect(window.location.pathname).toBe(PAGE));
    expect(page.sent(SAVE_QUIZ)).toHaveLength(1);
    expect(page.sent(SAVE_QUIZ)[0]).toMatchObject({ passPercent: 70, version: 4 });
    expect(await screen.findByText('Đã lưu đề.')).toBeInTheDocument();
  });

  it.each([
    ['has changed', manageQuiz, 'Đề đã được sửa ở nơi khác sau khi bạn soạn nháp.'],
    ['is gone', refuse(404), 'Đề đã bị xóa ở nơi khác sau khi bạn soạn nháp.'],
  ])('are not called a quiz when there is a draft of them and the saved version %s', async (_, server, text) => {
    const older = { ...manageQuiz, version: 1, questions: [{ ...manageQuiz.questions[0], prompt: 'Đang soạn' }] };
    localStorage.setItem(
      quizFormDraftKey('u-1', 'hw_a-1'),
      JSON.stringify({ savedAt: START, owner: 'earlier page', base: toQuizBase(older), content: toQuizForm(older) })
    );
    open(EDITOR, { [QUIZ]: server });
    const box = await screen.findByRole('region', { name: 'Bản nháp chưa lưu' });
    expect(box).toHaveTextContent('Đề này có bản nháp chưa lưu trên máy này');
    expect(box).toHaveTextContent(text);
    expect(within(box).getByRole('heading')).toHaveTextContent('Đề: Đọc hiểu');
    expect(box).not.toHaveTextContent(/quiz/i);
  });

  it('say that the assignment is gone', async () => {
    open(EDITOR, { [ONE]: refuse(404) });
    expect(await screen.findByText('Bài tập này không còn, có thể đã được thu hồi.')).toBeInTheDocument();
  });
});
