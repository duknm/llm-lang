// LỊCH SỬ THAY ĐỔI
// 2026-12-30: đồng hồ của máy nhanh hoặc chậm; API giả trả serverNow
// 2026-12-29: tạo file, bài về nhà phía người học: trang chủ, danh sách, trước khi làm, làm bài, hạn nộp cắt ngang, mất phản hồi, kết quả

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { durationText, formatDue } from '@/lib/assignments';
import { quizDraftKey } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRequest, FakeRoute } from '@/test/fakeApi';
import type { CourseDetail, MyAssignment, MyAssignmentResult, Quiz, QuizAttemptResult } from '@/types/api';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// By the clock of this device, wherever the tests run. A Monday.
const START = new Date(2026, 11, 28, 8, 0).getTime();
const at = (ms: number) => new Date(START + ms).toISOString();
/** How much too fast the clock of this device is. */
let clockError = 0;
const serverNow = () => Date.now() - clockError;
const KEY = quizDraftKey('u-1', 'hw_a-1');

const course: CourseDetail = {
  id: 'c-1', ownerId: 'u-9', ownerName: 'Miz', slug: 'hsk', title: 'Khóa HSK', description: '', level: 'Beginner',
  languageCode: null, languageName: null, track: null, status: 'Published', orderIndex: 1, chapterCount: 1, lessonCount: 1,
  completedLessons: 0, progressPercent: 0, isEnrolled: true,
  chapters: [{
    id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1,
    lessons: [{ id: 'l-1', chapterId: 'ch-1', title: 'Bài học', orderIndex: 1, isCompleted: false }],
  }],
};

const homework = (extra: Partial<MyAssignment> = {}): MyAssignment => ({
  id: 'a-1', courseId: 'c-1', courseSlug: 'hsk', courseTitle: 'Khóa HSK', title: 'Đọc hiểu', note: null, questionCount: 2,
  passPercent: 50, timeLimitMinutes: null, dueAt: at(3 * DAY + 13 * HOUR), allowLate: false, maxAttempts: 2, attemptCount: 0,
  status: 'Waiting', refusalCode: null, closesInSeconds: (3 * DAY + 13 * HOUR) / 1000, answersOpenAt: null, latest: null,
  serverNow: at(0), ...extra,
});
const latest = (extra = {}) => ({
  submittedAt: at(-HOUR), correctCount: 1, totalCount: 2, scorePercent: 50, passed: true, clientId: null, ...extra,
});
/** Due in so many minutes. */
const dueIn = (minutes: number, extra: Partial<MyAssignment> = {}) =>
  homework({ dueAt: at(minutes * MINUTE), closesInSeconds: minutes * 60, ...extra });

const quiz: Quiz = {
  passPercent: 50, timeLimitMinutes: null, language: null, passages: [],
  questions: ['q-1', 'q-2'].map((id) => ({ id, type: 'TypedAnswer', prompt: `Đề ${id}`, audioText: null, options: [], passageId: null })),
};
const graded: QuizAttemptResult = {
  correctCount: 1, totalCount: 2, scorePercent: 50, passPercent: 50, passed: true, submittedAt: at(MINUTE), isRepeat: false, answersOpenAt: null,
  results: [
    { questionId: 'q-1', isCorrect: true, correctAnswers: ['a'], explanation: null, givenAnswer: 'a' },
    { questionId: 'q-2', isCorrect: false, correctAnswers: ['b'], explanation: null, givenAnswer: '' },
  ],
};
const resultOf = (extra: Partial<MyAssignmentResult> = {}): MyAssignmentResult => ({
  language: null, answersOpenAt: null, serverNow: at(0),
  attempt: {
    id: 't-1', lessonId: null, lessonTitle: 'Đọc hiểu', submittedAt: at(-HOUR), correctCount: 1, totalCount: 2, scorePercent: 50,
    passed: true, isLatest: true,
  },
  answers: [{
    prompt: 'Đề q-1', givenAnswer: 'a', isCorrect: true, currentAnswers: ['a'], questionState: 'Unchanged', wordText: null,
  } as unknown as MyAssignmentResult['answers'][number]],
  passages: [], ...extra,
});
const refuse = (status: number, code?: string, detail = 'Máy chủ từ chối.') => () =>
  new Response(JSON.stringify({ detail, code }), { status });

const ONE = 'GET /api/assignments/a-1';
const LIST = 'GET /api/assignments';
const LOAD = 'GET /api/assignments/a-1/quiz';
const POST = 'POST /api/assignments/a-1/quiz/attempts';
const RESULT = 'GET /api/assignments/a-1/result';

/** Like the API, which says what time it was when it answered. */
const stamp = (data: unknown): unknown =>
  data instanceof Response ? data : Array.isArray(data) ? data.map(stamp) : { ...(data as object), serverNow: new Date(serverNow()).toISOString() };
const stamped = (route: FakeRoute): FakeRoute => async (request: FakeRequest) =>
  stamp(await (typeof route === 'function' ? route(request) : route));

function open(path: string, routes: Record<string, FakeRoute> = {}) {
  setStoredToken('jwt');
  const all: Record<string, FakeRoute> = {
    'GET /api/auth/me': { id: 'u-1', email: 'u@example.test', displayName: 'Moi', role: 'Learner', createdAt: at(-DAY) },
    'GET /api/courses': [course],
    'GET /api/courses/hsk': course,
    [LIST]: [homework()], [ONE]: homework(), [LOAD]: quiz, [POST]: graded, [RESULT]: resultOf(),
    ...routes,
  };
  const calls = fakeApi({ ...all, [LIST]: stamped(all[LIST]), [ONE]: stamped(all[ONE]), [RESULT]: stamped(all[RESULT]) });
  window.history.pushState({}, '', path);
  render(<App />);
  const count = (route: string) => calls.filter(({ method, path: called }) => `${method} ${called}` === route).length;
  const sent = () => calls.filter(({ method }) => method === 'POST').map(({ body }) => body as { clientId: string; answers: { answer: string }[] });
  return { calls, count, sent };
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const type = async (value: string) => fireEvent.change(await screen.findByRole('textbox'), { target: { value } });
const submit = () => {
  if (!screen.queryByRole('dialog')) click(/^Đã làm/);
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Bảng câu hỏi' })).getByRole('button', { name: /nộp bài/i }));
};
const comeBack = () => act(async () => void document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
const store = (extra: Partial<QuizDraft> = {}) =>
  localStorage.setItem(KEY, JSON.stringify({
    deadline: null, minutes: null, answers: { 'q-1': 'cũ' }, current: null, flagged: [], owner: 'earlier page', sent: false,
    code: 'code-1', savedAt: START, ...extra,
  }));
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as QuizDraft | null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  vi.setSystemTime(START);
  clockError = 0;
});
afterEach(() => {
  // App keeps one query cache for the whole file, see exercises.test.tsx.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Times in words', () => {
  it.each([
    [2 * DAY + HOUR, '2 ngày'], [DAY + 5 * HOUR, '1 ngày 5 giờ'], [DAY, '1 ngày'], [3 * HOUR, '3 giờ'],
    [80 * MINUTE, '1 giờ 20 phút'], [HOUR, '1 giờ'], [5 * MINUTE, '5 phút'], [4 * MINUTE + 1, '5 phút'], [1, '1 phút'],
  ])('%i ms is "%s"', (ms, text) => expect(durationText(ms)).toBe(text));

  it('names the day in the time of this device, and the year only when it is another one', () => {
    expect(formatDue(new Date(2026, 11, 31, 21, 0).toISOString())).toBe('21:00 Thứ Năm, 31/12');
    expect(formatDue(new Date(2027, 0, 3, 9, 5).toISOString())).toBe('09:05 Chủ Nhật, 3/1/2027');
  });
});

describe('"Bài cần nộp" on the home page', () => {
  const frame = async () => within(await screen.findByRole('region', { name: /^Bài cần nộp/ }));

  it('shows what can still be submitted, before everything else', async () => {
    open('/', {
      [LIST]: [
        homework({ id: 'a-late', title: 'Quá hạn mở', dueAt: at(-DAY), status: 'Overdue', allowLate: true, closesInSeconds: null }),
        dueIn(80, { timeLimitMinutes: 30 }),
        homework({ id: 'a-closed', title: 'Đã đóng', dueAt: at(-DAY), status: 'Overdue', refusalCode: 'AssignmentClosed', closesInSeconds: 0 }),
        homework({ id: 'a-done', title: 'Đã nộp rồi', status: 'OnTime', attemptCount: 1, latest: latest() }),
      ],
    });
    const items = (await frame()).getAllByRole('listitem');
    expect(items.map((item) => within(item).getByRole('link').textContent)).toEqual(['Quá hạn mở', 'Đọc hiểu']);
    expect(items[0]).toHaveTextContent('Quá hạn, vẫn nộp được');
    expect(items[1]).toHaveTextContent('Khóa HSK · 2 câu · 30 phút');
    expect(items[1]).toHaveTextContent('Hạn: 09:20 Thứ Hai, 28/12');
    expect(items[1]).toHaveTextContent('Còn 1 giờ 20 phút');
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent('Bài cần nộp (2)');
  });

  it('counts down while the page stays open, without asking the API', async () => {
    const page = open('/', { [LIST]: [dueIn(80)] });
    await screen.findByText('Còn 1 giờ 20 phút');
    await pass(10 * MINUTE);
    expect(screen.getByText('Còn 1 giờ 10 phút')).toBeInTheDocument();
    expect(page.count(LIST)).toBe(1);
  });

  it.each([
    ['there is none', []],
    ['the API is older', refuse(404)],
  ])('is not there when %s', async (_, answer) => {
    const page = open('/', { [LIST]: answer });
    await waitFor(() => expect(page.count(LIST)).toBe(1));
    expect(await screen.findByRole('heading', { name: 'Chào Moi' })).toBeInTheDocument();
    await pass(1000);
    expect(screen.queryByText(/Bài cần nộp|Không tải được/)).not.toBeInTheDocument();
  });

  it('says so when it cannot be loaded, and leaves the rest of the page alone', async () => {
    open('/', { [LIST]: refuse(400, undefined, 'Hỏng rồi.') });
    expect((await frame()).getByRole('alert')).toHaveTextContent('Hỏng rồi.');
    expect(screen.getByRole('heading', { name: 'Chào Moi' })).toBeInTheDocument();
  });
});

describe('Homework in a course', () => {
  const all = [
    homework({ id: 'a-closed', title: 'Đã đóng', dueAt: at(-DAY), status: 'Overdue', refusalCode: 'AssignmentClosed', closesInSeconds: 0 }),
    homework(),
    homework({ id: 'a-done', title: 'Xem được', status: 'Late', attemptCount: 1, latest: latest() }),
    homework({ id: 'a-hidden', title: 'Còn giấu', status: 'OnTime', attemptCount: 1, latest: latest(), answersOpenAt: at(DAY) }),
    homework({ id: 'a-other', title: 'Khóa khác', courseId: 'c-2', courseSlug: 'other' }),
  ];

  it('is reached from the course page and sorted into three groups', async () => {
    open('/courses/hsk', { [LIST]: all });
    const entrance = await screen.findByRole('link', { name: /^Bài tập \(4\)/ });
    expect(entrance).toHaveTextContent('1 cần nộp');
    fireEvent.click(entrance);
    const group = async (name: string) => within(await screen.findByRole('region', { name }));
    expect((await group('Cần nộp')).getAllByRole('listitem')).toHaveLength(1);
    expect((await group('Hết hạn, chưa nộp')).getByText('Đã đóng')).toBeInTheDocument();
    const done = await group('Đã nộp');
    const [hidden, shown] = done.getAllByRole('listitem');
    expect(hidden).toHaveTextContent('Đúng hạn50%Đáp án mở lúc 08:00 Thứ Ba, 29/12');
    expect(within(hidden).queryByRole('link', { name: /Xem kết quả/ })).not.toBeInTheDocument();
    expect(shown).toHaveTextContent('Nộp trễ');
    expect(within(shown).getByRole('link', { name: 'Xem kết quả : Xem được' })).toHaveAttribute('href', '/assignments/a-done/result');
    expect(screen.queryByText('Khóa khác')).not.toBeInTheDocument();
  });

  it('leaves the course page as it was with an older API', async () => {
    const page = open('/courses/hsk', { [LIST]: refuse(404) });
    await waitFor(() => expect(page.count(LIST)).toBe(1));
    expect(await screen.findByRole('heading', { name: 'Khóa HSK' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Bài tập/ })).not.toBeInTheDocument();
  });
});

describe('Before the start', () => {
  it('says what the rules are, and keeps the line breaks of the note without reading it as Markdown', async () => {
    open('/assignments/a-1', { [ONE]: homework({ note: 'Đọc kỹ **đề**.\nLàm một mình.', timeLimitMinutes: 20, answersOpenAt: at(DAY) }) });
    const note = await screen.findByText(/Đọc kỹ/);
    expect(note.textContent).toBe('Đọc kỹ **đề**.\nLàm một mình.');
    expect(note).toHaveClass('whitespace-pre-line');
    expect(screen.getByText('Hạn nộp: 21:00 Thứ Năm, 31/12')).toBeInTheDocument();
    expect(screen.getByText('Còn 3 ngày')).toBeInTheDocument();
    const facts = screen.getAllByRole('definition').map((fact) => fact.textContent);
    expect(facts).toEqual([
      '2 câu, đạt từ 50%', '20 phút, tính từ lúc bắt đầu', 'Còn 2/2 lần', 'Không nhận bài sau hạn', 'Mở lúc 08:00 Thứ Ba, 29/12',
    ]);
    expect(screen.getByRole('link', { name: 'Làm bài' })).toHaveAttribute('href', '/assignments/a-1/quiz');
  });

  it.each([
    ['AttemptsUsedUp', { attemptCount: 2, latest: latest() }, 'Bạn đã dùng hết số lần làm bài này.'],
    ['AssignmentClosed', { closesInSeconds: 0 }, 'Đã hết hạn nộp, bạn chưa nộp bài này.'],
    ['AssignmentClosed', { closesInSeconds: 0, latest: latest() }, 'Đã hết hạn nộp, không làm lại được nữa.'],
  ] as const)('says why it cannot be done: %s', async (refusalCode, extra, text) => {
    open('/assignments/a-1', { [ONE]: homework({ refusalCode, ...extra }) });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByText(/^Đã làm \d\/2 lần$/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Làm/ })).not.toBeInTheDocument();
  });

  it('says that the clock will stop at the due time when that comes first', async () => {
    open('/assignments/a-1', { [ONE]: dueIn(12, { timeLimitMinutes: 30 }) });
    expect(await screen.findByText(/Còn chưa tới 30 phút là đến hạn nộp. Đồng hồ sẽ dừng lúc 08:12 Thứ Hai/)).toBeInTheDocument();
  });

  it('loads again once at the due time and once two minutes later, never in between', async () => {
    const page = open('/assignments/a-1', { [ONE]: () => dueIn(10 - (Date.now() - START) / MINUTE, { dueAt: at(10 * MINUTE) }) });
    await screen.findByRole('link', { name: 'Làm bài' });
    await pass(9 * MINUTE);
    expect(page.count(ONE)).toBe(1);
    await pass(MINUTE + 2000);
    expect(page.count(ONE)).toBe(2);
    await pass(MINUTE);
    expect(page.count(ONE)).toBe(2);
    await pass(MINUTE + 2000);
    expect(page.count(ONE)).toBe(3);
    await pass(30 * MINUTE);
    expect(page.count(ONE)).toBe(3);
  });

  it('has nothing to start in the two minutes after the due time', async () => {
    open('/assignments/a-1', { [ONE]: dueIn(-1, { closesInSeconds: 0 }) });
    expect(await screen.findByText('Đã đến hạn nộp, không bắt đầu lượt mới được nữa.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Làm bài' })).not.toBeInTheDocument();
  });

  it('says that the due time has come when nothing was answered until then', async () => {
    store({ answers: {} });
    const page = open('/assignments/a-1', { [ONE]: () => dueIn(5 - (Date.now() - START) / MINUTE, { dueAt: at(5 * MINUTE) }) });
    await screen.findByRole('link', { name: 'Làm tiếp' });
    // First it leaves some time to the tab that may have the attempt open.
    await pass(5 * MINUTE + 2000);
    await pass(6000);
    expect(screen.getByRole('alert')).toHaveTextContent('Đã đến hạn nộp, bạn chưa trả lời câu nào nên bài không được nộp.');
    expect(page.sent()).toEqual([]);
  });

  it('says that it was taken back, and that the answers are still here', async () => {
    store();
    open('/assignments/a-1', { [ONE]: refuse(404, undefined, 'Không tìm thấy bài tập này. Có thể bài đã được thu hồi.') });
    expect(await screen.findByRole('alert')).toHaveTextContent('Có thể bài đã được thu hồi.');
    expect(screen.getByText(/Câu trả lời của bạn vẫn được giữ trên máy này/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại' })).not.toBeInTheDocument();
  });
});

describe.each([
  ['5 minutes fast', 5 * MINUTE],
  ['3 hours fast', 3 * HOUR],
  ['3 hours slow', -3 * HOUR],
])('With a device clock that is %s', (_, error) => {
  const due = 80 * MINUTE;
  /** What the API answers now. `late`: may be submitted late. */
  const current = (late: boolean) => {
    const now = serverNow() - START;
    const isOver = now > due + 2 * MINUTE;
    return homework({
      dueAt: at(due), allowLate: late, status: isOver ? 'Overdue' : 'Waiting', refusalCode: isOver && !late ? 'AssignmentClosed' : null,
      closesInSeconds: late ? null : Math.max(0, Math.floor((due - now) / 1000)),
    });
  };
  beforeEach(() => {
    clockError = error;
    vi.setSystemTime(START + error);
  });

  it.each([
    ['cuts it off', false],
    ['does not cut it off', true],
  ])('says how long is really left when the due time %s, and names the due time as the API does', async (_name, late) => {
    const page = open('/', { [LIST]: () => [current(late)] });
    expect(await screen.findByText('Còn 1 giờ 20 phút')).toBeInTheDocument();
    expect(screen.getByText('Hạn: 09:20 Thứ Hai, 28/12')).toBeInTheDocument();
    await pass(10 * MINUTE);
    expect(screen.getByText('Còn 1 giờ 10 phút')).toBeInTheDocument();
    expect(page.count(LIST)).toBe(1);
  });

  it.each([
    ['cuts it off', false, 'Đã hết hạn nộp, bạn chưa nộp bài này.'],
    ['does not cut it off', true, 'Quá hạn, vẫn nộp được'],
  ])('loads again at the due time and two minutes later when that %s, and only then', async (_name, late, text) => {
    const page = open('/assignments/a-1', { [ONE]: () => current(late) });
    await screen.findByRole('link', { name: 'Làm bài' });
    await pass(due - MINUTE);
    expect(page.count(ONE)).toBe(1);
    await pass(MINUTE + 2000);
    expect(page.count(ONE)).toBe(2);
    expect(screen.getByText('Đã đến hạn')).toBeInTheDocument();
    await pass(MINUTE);
    expect(page.count(ONE)).toBe(2);
    await pass(MINUTE + 2000);
    expect(page.count(ONE)).toBe(3);
    expect(screen.getByText(text)).toBeInTheDocument();
    await pass(4 * HOUR);
    expect(page.count(ONE)).toBe(3);
  });

  it('knows in the two minutes after the due time that it has come', async () => {
    vi.setSystemTime(START + error + due + MINUTE);
    const page = open('/assignments/a-1', { [ONE]: () => current(false) });
    expect(await screen.findByText('Đã đến hạn')).toBeInTheDocument();
    expect(screen.getByText('Đã đến hạn nộp, không bắt đầu lượt mới được nữa.')).toBeInTheDocument();
    await pass(MINUTE + 2000);
    expect(screen.getByText('Đã hết hạn nộp, bạn chưa nộp bài này.')).toBeInTheDocument();
    expect(page.count(ONE)).toBe(2);
  });

  it('opens the answers by itself, once', async () => {
    const opens = 10 * MINUTE;
    const page = open('/assignments/a-1/result', {
      [RESULT]: () => (serverNow() <= START + opens ? resultOf({ answersOpenAt: at(opens), answers: [] }) : resultOf()),
    });
    expect(await screen.findByText(/08:10 Thứ Hai, 28\/12/)).toBeInTheDocument();
    await pass(opens - MINUTE);
    expect(page.count(RESULT)).toBe(1);
    await pass(MINUTE + 2000);
    expect(screen.getByRole('button', { name: /^Câu 1/ })).toBeInTheDocument();
    await pass(4 * HOUR);
    expect(page.count(RESULT)).toBe(2);
  });

  it('stays calm when every answer takes another time to arrive', async () => {
    let answers = 0;
    // The answer of the API is up to 800 ms old when it gets here.
    const slow = () => {
      const seen = current(false);
      return new Promise((resolve) => setTimeout(() => resolve(seen), (answers++ % 3) * 400));
    };
    const page = open('/assignments/a-1/quiz', { [ONE]: slow });
    await type('a');
    for (let i = 2; i <= 6; i++) {
      await pass(11 * MINUTE + 30_000);
      await comeBack();
      await pass(1000);
      expect(page.count(ONE)).toBe(i);
    }
    // 57 minutes and 35 seconds have passed.
    expect(screen.getByRole('timer')).toHaveTextContent(/22:[12]\d/);
    expect(page.sent()).toEqual([]);
    await pass(23 * MINUTE);
    expect(page.sent()).toHaveLength(1);
  });
});

describe('Taking it', () => {
  it('keeps a draft of its own, submits with its code, and leads back to the assignment', async () => {
    const page = open('/assignments/a-1/quiz');
    await type('a');
    expect(stored()).toMatchObject({ deadline: null, answers: { 'q-1': 'a' } });
    const { code } = stored()!;
    submit();
    expect(await screen.findByText(/Đúng 1\/2 câu/)).toBeInTheDocument();
    expect(page.sent()).toEqual([{ clientId: code, answers: [{ questionId: 'q-1', answer: 'a' }, { questionId: 'q-2', answer: '' }] }]);
    expect(stored()).toBeNull();
    expect(screen.queryByRole('button', { name: /Bài tiếp theo|Về khóa học|Về bài học/ })).not.toBeInTheDocument();
    // Not only in the frame of this page: the list and the assignment are loaded again.
    await waitFor(() => expect(page.count(ONE)).toBe(2));
    click('Về bài tập');
    expect(await screen.findByRole('heading', { level: 1, name: 'Đọc hiểu' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/assignments/a-1');
  });

  it('goes on after F5 with an untimed attempt, which never submits itself', async () => {
    store({ current: 'q-1' });
    const page = open('/assignments/a-1', { [ONE]: homework({ closesInSeconds: null, allowLate: true }) });
    expect(await screen.findByText('Đang làm dở, đã trả lời 1/2 câu.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Làm tiếp' }));
    expect(await screen.findByRole('textbox')).toHaveValue('cũ');
    await pass(5 * DAY);
    expect(page.sent()).toEqual([]);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('offers to do it again only when that is allowed', async () => {
    let isDone = false;
    open('/assignments/a-1/quiz', {
      [ONE]: () => homework(isDone ? { attemptCount: 2, refusalCode: 'AttemptsUsedUp', latest: latest() } : {}),
      [POST]: () => { isDone = true; return graded; },
    });
    await type('a');
    submit();
    await screen.findByText(/Đúng 1\/2 câu/);
    await pass(1000);
    expect(screen.queryByRole('button', { name: 'Làm lại' })).not.toBeInTheDocument();
  });

  it('shows the score and when the answers open, but no question, while they are hidden', async () => {
    open('/assignments/a-1/quiz', { [POST]: { ...graded, results: [], answersOpenAt: at(DAY) } });
    await type('a');
    submit();
    expect(await screen.findByText(/Đúng 1\/2 câu/)).toBeInTheDocument();
    expect(screen.getByText(/08:00 Thứ Ba, 29\/12/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Câu 1/ })).not.toBeInTheDocument();
  });

  it('sends the same code again after the network failed, and says when the first one had arrived', async () => {
    let tries = 0;
    const page = open('/assignments/a-1/quiz', {
      [POST]: () => {
        if (tries++ === 0) throw new TypeError('Failed to fetch');
        return { ...graded, isRepeat: true };
      },
    });
    await type('a');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không nhận được phản hồi từ máy chủ. Hãy thử nộp lại.');
    expect(stored()).toMatchObject({ answers: { 'q-1': 'a' }, sent: false });
    fireEvent.click(screen.queryByRole('dialog') ? screen.getByRole('button', { name: /Đóng/ }) : document.body);
    await type('đã sửa');
    submit();
    expect(await screen.findByText(/Bài này đã được nộp lúc 08:01 Thứ Hai, 28\/12, phần sửa sau đó không được tính/)).toBeInTheDocument();
    const [first, second] = page.sent();
    expect(second.clientId).toBe(first.clientId);
    expect(second.answers[0].answer).toBe('đã sửa');
  });

  it('shows the result instead of the draft when the attempt had arrived after all', async () => {
    store();
    open('/assignments/a-1/quiz', { [ONE]: homework({ attemptCount: 1, latest: latest({ clientId: 'code-1' }) }) });
    expect(await screen.findByText(/Đạt · Đúng 1\/2 câu/)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/assignments/a-1/result');
    expect(stored()).toBeNull();
  });

  it('keeps the draft of another attempt than the one that arrived', async () => {
    store();
    open('/assignments/a-1', { [ONE]: homework({ attemptCount: 1, latest: latest({ clientId: 'code-0' }) }) });
    expect(await screen.findByRole('link', { name: 'Làm tiếp' })).toBeInTheDocument();
    expect(stored()?.code).toBe('code-1');
  });

  it.each([
    ['withdrawn', refuse(404, undefined, 'Bài đã được thu hồi.'), 'Bài đã được thu hồi.'],
    ['closed', refuse(409, 'AssignmentClosed', 'Bài tập này đã hết hạn nộp.'), 'Bài tập này đã hết hạn nộp.'],
    ['used up', refuse(409, 'AttemptsUsedUp', 'Bạn đã dùng hết số lần làm.'), 'Bạn đã dùng hết số lần làm.'],
  ])('says why it was refused and keeps the answers: %s', async (_, answer, text) => {
    const page = open('/assignments/a-1/quiz', { [POST]: answer });
    await type('a');
    submit();
    expect(await screen.findByText(new RegExp(text))).toBeInTheDocument();
    expect(stored()?.answers).toEqual({ 'q-1': 'a' });
    // Not taken for a changed quiz, whose questions would be loaded again.
    expect(page.count(LOAD)).toBe(1);
  });
});

describe('The due time during an attempt', () => {
  it('names the time while it is far away, then counts, then submits what is there', async () => {
    const page = open('/assignments/a-1/quiz', { [ONE]: () => dueIn(90 - (Date.now() - START) / MINUTE, { dueAt: at(90 * MINUTE) }) });
    await type('a');
    expect(screen.getByText('Hạn nộp 09:30 Thứ Hai')).toBeInTheDocument();
    await pass(31 * MINUTE);
    expect(screen.queryByText('Hạn nộp 09:30 Thứ Hai')).not.toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/58:|59:/);
    expect(page.sent()).toEqual([]);
    await pass(60 * MINUTE);
    expect(await screen.findByText(/Đã đến hạn nộp\./)).toBeInTheDocument();
    expect(page.sent()).toHaveLength(1);
    expect(page.sent()[0].answers[0].answer).toBe('a');
  });

  it('comes before the time limit when it is earlier', async () => {
    const page = open('/assignments/a-1/quiz', { [ONE]: dueIn(5, { timeLimitMinutes: 30 }), [LOAD]: { ...quiz, timeLimitMinutes: 30 } });
    expect(await screen.findByText(/Đồng hồ sẽ dừng lúc 08:05/)).toBeInTheDocument();
    click('Bắt đầu làm bài');
    await type('a');
    await pass(4 * MINUTE);
    expect(page.sent()).toHaveLength(0);
    await pass(70_000);
    expect(page.sent()).toHaveLength(1);
  });

  it('does not submit a blank attempt, and offers no other', async () => {
    const page = open('/assignments/a-1/quiz', { [ONE]: dueIn(5) });
    await screen.findByRole('textbox');
    await pass(5 * MINUTE + 3000);
    expect(await screen.findByText('Đã đến hạn nộp, bạn chưa trả lời câu nào nên bài không được nộp.')).toBeInTheDocument();
    expect(page.sent()).toEqual([]);
    click('Về bài tập');
    expect(window.location.pathname).toBe('/assignments/a-1');
  });

  it('moves when the learner comes back to this tab and has got more time', async () => {
    let due = 5;
    const page = open('/assignments/a-1/quiz', { [ONE]: () => dueIn(due - (Date.now() - START) / MINUTE, { dueAt: at(due * MINUTE) }) });
    await type('a');
    due = 40;
    await pass(MINUTE);
    await comeBack();
    await waitFor(() => expect(page.count(ONE)).toBe(2));
    await pass(10 * MINUTE);
    expect(page.sent()).toEqual([]);
    expect(screen.getByRole('timer')).toHaveTextContent(/2[89]:/);
    await pass(30 * MINUTE);
    expect(page.sent()).toHaveLength(1);
  });

  it('is left out when a late submission is allowed', async () => {
    const page = open('/assignments/a-1/quiz', { [ONE]: homework({ dueAt: at(5 * MINUTE), closesInSeconds: null, allowLate: true }) });
    await type('a');
    await pass(DAY);
    expect(page.sent()).toEqual([]);
  });

  it('keeps an attempt that was refused at the end, to submit it after an extension', async () => {
    let isExtended = false;
    let isClosed = true;
    const page = open('/assignments/a-1/quiz', {
      [ONE]: () => (isExtended ? homework() : dueIn(5 - (Date.now() - START) / MINUTE, { dueAt: at(5 * MINUTE) })),
      [POST]: () => (isClosed ? refuse(409, 'AssignmentClosed', 'Bài tập này đã hết hạn nộp.')() : graded),
    });
    await type('a');
    await pass(5 * MINUTE + 3000);
    expect(await screen.findByText(/Bài tập này đã hết hạn nộp/)).toBeInTheDocument();
    expect(stored()?.answers).toEqual({ 'q-1': 'a' });
    isExtended = true;
    isClosed = false;
    // The refusal has just loaded it again.
    await pass(15_000);
    await comeBack();
    await pass(1000);
    // It is not true any more.
    expect(screen.queryByText(/Bài tập này đã hết hạn nộp/)).not.toBeInTheDocument();
    submit();
    expect(await screen.findByText(/Đúng 1\/2 câu/)).toBeInTheDocument();
    const [first, second] = page.sent();
    expect(second.clientId).toBe(first.clientId);
  });
});

describe('The result', () => {
  it('shows every answer later on, as the own ones', async () => {
    open('/assignments/a-1/result');
    expect(await screen.findByText(/Đạt · Đúng 1\/2 câu \(50%\)/)).toBeInTheDocument();
    expect(screen.getByText('Nộp lúc 07:00 Thứ Hai, 28/12')).toBeInTheDocument();
    expect(screen.getByText(/có thể khác lúc bạn làm bài/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Câu 1/ })).toBeInTheDocument();
  });

  it('has the score and the opening time only while the answers are hidden, and opens at that time', async () => {
    const page = open('/assignments/a-1/result', {
      [RESULT]: () => (Date.now() < START + 10 * MINUTE ? resultOf({ answersOpenAt: at(10 * MINUTE), answers: [] }) : resultOf()),
    });
    expect(await screen.findByText(/08:10 Thứ Hai, 28\/12/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Câu 1/ })).not.toBeInTheDocument();
    await pass(10 * MINUTE + 2000);
    expect(await screen.findByRole('button', { name: /^Câu 1/ })).toBeInTheDocument();
    expect(page.count(RESULT)).toBe(2);
  });
});
