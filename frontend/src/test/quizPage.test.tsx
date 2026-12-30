// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu số không đọc được thì ở lại một lần khi bấm Enter hoặc "Sau"
// 2026-12-30: thêm ca câu trả lời bằng số và lựa chọn có công thức
// 2026-12-30: bài không giới hạn giờ có nháp nên rời trang không mất câu trả lời
// 2026-12-29: kết quả là lưới số câu và cửa sổ một câu; Trước, Sau đi theo bộ lọc
// 2026-12-28: thêm ca tab khác đang nộp một bài trống
// 2026-12-28: thêm ca nộp sát giờ rồi rời trang, hai lượt liên tiếp trên một khung quiz, báo lỗi nộp, một hộp thoại mỗi lúc, bấm đúp nút thoát
// 2026-12-28: tạo file, màn làm quiz từng câu, bảng câu hỏi, hỏi trước khi rời, kết quả, khung quiz trong bài học

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, TOKEN_STORAGE_KEY, setStoredToken } from '@/api/client';
import { quizDraftKey } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRequest, FakeRoute } from '@/test/fakeApi';
import type { LessonDetail, Quiz, QuizAttemptResult, QuizQuestion, User } from '@/types/api';

const MINUTE = 60_000;
const START = new Date('2026-12-28T08:00:00Z').getTime();
let testNumber = 0;
const uid = (name: string) => `${name}-${testNumber}`;
const lessonPath = () => `/lessons/${uid('l')}`;
const quizPath = () => `${lessonPath()}/quiz`;
const key = () => quizDraftKey(uid('u'), uid('l'));

const user = (): User => ({
  id: uid('u'), email: 'user@example.test', displayName: 'Moi', role: 'Learner', createdAt: '2026-01-01T00:00:00Z',
});
const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: 'zh-CN' };
const passage = { id: 'p-1', title: null, content: 'The passage', source: null };
const typed = (id: string, extra: Partial<QuizQuestion> = {}): QuizQuestion => ({
  id, type: 'TypedAnswer', prompt: `Prompt ${id}`, audioText: null, options: [], passageId: null, ...extra,
});
const choice = (id: string, extra: Partial<QuizQuestion> = {}): QuizQuestion =>
  typed(id, { type: 'SingleChoice', options: ['one', 'two', 'three'], ...extra });
const questions = [typed('q-1'), typed('q-2'), choice('q-3', { passageId: 'p-1' })];
const quizOf = (limit: number | null, extra: Partial<Quiz> = {}): Quiz => ({
  passPercent: 80, timeLimitMinutes: limit, language: null, passages: [passage], questions, ...extra,
});
const lessonOf = (limit: number | null, extra: Partial<LessonDetail> = {}, best: number | null = null): LessonDetail => ({
  id: uid('l'), chapterId: 'ch', courseId: uid('c'), courseSlug: uid('c'), courseTitle: 'Khóa', chapterTitle: 'Chương', title: 'Bài 1',
  contentMarkdown: 'Nội dung', orderIndex: 1, language: null, words: [], isCompleted: false, nextLessonId: uid('next'), nextLessonTitle: 'Bài 2',
  quiz: { questionCount: 3, passPercent: 80, bestScorePercent: best, timeLimitMinutes: limit }, ...extra,
});
/** q-1 is right, q-2 was left blank, q-3 is wrong. */
const failed: QuizAttemptResult = {
  correctCount: 1, totalCount: 3, scorePercent: 33, passPercent: 80, passed: false,
  results: [
    { questionId: 'q-1', isCorrect: true, correctAnswers: ['a'], explanation: null },
    { questionId: 'q-2', isCorrect: false, correctAnswers: ['b', 'bb'], explanation: 'Because' },
    { questionId: 'q-3', isCorrect: false, correctAnswers: ['two'], explanation: null },
  ],
};
const passed: QuizAttemptResult = { ...failed, passed: true, correctCount: 3, scorePercent: 100 };
const problem = (status: number, detail = 'Quá nhiều yêu cầu.') => () => new Response(JSON.stringify({ detail }), { status });
const pending = () => {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
};

/** `{l}` in a route stands for the lesson. */
function openApp(path: string, limit: number | null = null, routes: Record<string, FakeRoute> = {}) {
  setStoredToken('jwt');
  const calls: FakeRequest[] = fakeApi({
    'GET /api/auth/me': user(),
    [`GET /api${lessonPath()}`]: lessonOf(limit),
    [`GET /api${quizPath()}`]: quizOf(limit),
    [`POST /api${quizPath()}/attempts`]: failed,
    [`GET /api/lessons/${uid('next')}`]: lessonOf(null, { id: uid('next'), title: 'Bài 2', quiz: null }),
    ...Object.fromEntries(Object.entries(routes).map(([route, answer]) => [route.replace('{l}', uid('l')), answer])),
  });
  window.history.pushState({}, '', path);
  const view = render(<App />);
  return { ...view, calls, posts: () => calls.filter((c) => c.method === 'POST').length };
}
const POST = 'POST /api/lessons/{l}/quiz/attempts';
/** Answers each call with the next one, and keeps the last. */
const inTurn = (...answers: (() => unknown)[]) => () => (answers.length > 1 ? answers.shift()! : answers[0])();
/** The app of another tab, or of this one after F5: nothing is shared but what the browser stores. */
async function openFreshApp(path: string) {
  vi.resetModules();
  const { default: FreshApp } = await import('@/App');
  window.history.pushState({}, '', path);
  return render(<FreshApp />);
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const findLink = (name: string) => screen.findByRole('link', { name });
const question = (n: number) => screen.findByRole('group', { name: `Câu ${n}` });
const type = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const grid = () => {
  if (!screen.queryByRole('dialog')) click(/^Đã làm/);
  return within(screen.getByRole('dialog', { name: 'Bảng câu hỏi' }));
};
const submit = () => fireEvent.click(grid().getByRole('button', { name: /nộp bài/i }));
const leaveDialog = () => screen.findByRole('dialog', { name: 'Thoát khỏi quiz?' });
const quizBox = () => within(screen.getByRole('region', { name: 'Quiz cuối bài' }));
const findQuizBox = async () => within(await screen.findByRole('region', { name: 'Quiz cuối bài' }));
const back = () => act(async () => window.history.back());
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

/** From the lesson to the first question, as a learner does. */
async function openQuiz(limit: number | null = null, routes?: Record<string, FakeRoute>) {
  const page = openApp(lessonPath(), limit, routes);
  fireEvent.click((await findQuizBox()).getByRole('link', { name: 'Làm quiz' }));
  if (limit) fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu làm bài' }));
  await question(1);
  return page;
}

const blockStorage = () =>
  void vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

const draftOf = (changes: Partial<QuizDraft> = {}): QuizDraft => ({
  deadline: START + 10 * MINUTE, minutes: 10, answers: { 'q-1': 'saved' }, current: null, flagged: [], owner: 'other tab', sent: false,
  code: 'code-1', savedAt: START, ...changes,
});
const store = (draft: unknown) => localStorage.setItem(key(), JSON.stringify(draft));
const stored = () => JSON.parse(localStorage.getItem(key()) ?? 'null') as QuizDraft | null;
/** Another tab writes the draft, or removes it, and this one hears of it. */
const otherTab = (draft: QuizDraft | null) => {
  if (draft) store(draft);
  else localStorage.removeItem(key());
  tellStorage(key());
};
const tellStorage = (changed: string) => act(() => void window.dispatchEvent(new StorageEvent('storage', { key: changed })));

beforeEach(() => {
  testNumber += 1;
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  vi.setSystemTime(START);
});
afterEach(() => {
  // Before the timers and the API are taken away. No test shares an id with another, so the cache may stay.
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('One question at a time', () => {
  it('has no header, menu or footer of the site', async () => {
    await openQuiz();
    expect(screen.getByRole('heading', { level: 1, name: 'Bài 1' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Menu chính' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Các trang chính' })).not.toBeInTheDocument();
    expect(screen.queryByText('LLMoon — Last-minute Language Moon')).not.toBeInTheDocument();
  });

  it('goes back and forth, focuses the question that came up, and keeps the answers', async () => {
    await openQuiz();
    expect(button('Trước')).toBeDisabled();
    type('a');
    click('Sau');
    expect(await question(2)).toHaveFocus();
    expect(screen.queryByText('Prompt q-1')).not.toBeInTheDocument();
    click('Sau');
    fireEvent.click(screen.getByRole('radio', { name: 'B. two' }));
    expect(screen.getAllByRole('radio').map((r) => r.parentElement!.textContent)).toEqual(['A. one', 'B. two', 'C. three']);
    expect(button('Đã làm 2/3')).toBeInTheDocument();
    click('Trước');
    click('Trước');
    expect(screen.getByRole('textbox')).toHaveValue('a');
  });

  it('goes on with Enter in a typed answer, ready to type, and never submits with it', async () => {
    const page = await openQuiz(null, { 'GET /api/lessons/{l}/quiz': quizOf(null, { questions: [typed('q-1'), typed('q-2')] }) });
    const enter = () => fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    type('a');
    enter();
    await question(2);
    expect(screen.getByRole('textbox')).toHaveFocus();
    type('b');
    enter();
    expect(grid().getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
    expect(page.posts()).toBe(0);
  });

  it('stops the voice on another question and when submitting', async () => {
    const cancel = vi.fn();
    const voice = { lang: 'zh-CN' };
    vi.stubGlobal('speechSynthesis', { getVoices: () => [voice], addEventListener: vi.fn(), removeEventListener: vi.fn(), cancel, speak: vi.fn() });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const spoken = [typed('q-1', { audioText: 'x' }), typed('q-2', { audioText: 'y' })];
    await openQuiz(null, { 'GET /api/lessons/{l}/quiz': quizOf(null, { language: chinese as Quiz['language'], questions: spoken }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Nghe' }));
    cancel.mockClear();
    click('Sau');
    expect(cancel).toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Nghe' }));
    grid();
    cancel.mockClear();
    submit();
    expect(cancel).toHaveBeenCalled();
  });
});

describe('Question grid', () => {
  it('says in words how each question stands, counts, and goes to the one picked', async () => {
    const page = await openQuiz();
    type('a');
    click('Sau');
    click('Đánh dấu xem lại');
    expect(button('Đánh dấu xem lại')).toHaveAttribute('aria-pressed', 'true');
    const names = () => grid().getAllByRole('button', { name: /^Câu/ }).map((b) => b.getAttribute('aria-label'));
    expect(names()).toEqual(['Câu 1, đã làm', 'Câu 2, chưa làm, đánh dấu', 'Câu 3, chưa làm']);
    expect(grid().getByRole('button', { name: /^Câu 2/ })).toHaveAttribute('aria-current', 'true');
    expect(grid().getByText('Còn 2 câu chưa trả lời, sẽ tính là sai.')).toBeInTheDocument();
    expect(grid().getByText('1 câu đang đánh dấu.')).toBeInTheDocument();
    expect(grid().getByRole('button', { name: 'Vẫn nộp bài' })).toBeEnabled();

    fireEvent.click(grid().getByRole('button', { name: /^Câu 3/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await question(3)).toHaveFocus();
    // The button of the last question only opens the grid.
    click('Nộp bài');
    expect(grid().getByRole('button', { name: 'Vẫn nộp bài' })).toBeInTheDocument();
    expect(page.posts()).toBe(0);
  });
});

describe('A question answered with a number', () => {
  const NUMBER = { 'GET /api/lessons/{l}/quiz': quizOf(null, { questions: [typed('q-1', { type: 'NumberAnswer' }), choice('q-2', { options: ['$\\frac{1}{2}$', '$2$'] })] }) };

  it('takes what is typed, and keeps it over a reload in the middle', async () => {
    const page = await openQuiz(null, NUMBER);
    type('1/2');
    expect(screen.getByRole('textbox')).toHaveValue('1/2');
    // Enter is ready to go on, as in every typed answer.
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    await question(2);
    page.unmount();

    const { calls } = openApp(quizPath(), null, NUMBER);
    await question(2);
    fireEvent.click(screen.getByRole('radio', { name: 'A. \\frac{1}{2}' }));
    click('Trước');
    await question(1);
    expect(screen.getByRole('textbox')).toHaveValue('1/2');
    submit();
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    // The option goes back exactly as it came: the API compares the text.
    expect((calls.find((c) => c.method === 'POST')!.body as { answers: unknown }).answers).toEqual([
      { questionId: 'q-1', answer: '1/2' }, { questionId: 'q-2', answer: '$\\frac{1}{2}$' },
    ]);
  });

  it('says how to write it, and warns on leaving the field only when it cannot be read', async () => {
    await openQuiz(null, NUMBER);
    const box = screen.getByRole('textbox');
    const hint = 'Viết số, ví dụ 0,5 hoặc 1/2 hoặc -3. Không ghi đơn vị. Nhiều số thì cách nhau bằng dấu ;';
    const problem = 'Chưa đọc được thành số, nộp như vậy sẽ bị tính là sai.';
    expect(box).toHaveAccessibleDescription(hint);
    expect(box).toHaveAttribute('inputmode', 'text');
    type('5 cm');
    expect(screen.queryByText(problem)).not.toBeInTheDocument();
    fireEvent.blur(box);
    expect(box).toHaveAccessibleDescription(`${problem} ${hint}`);
    type('5');
    expect(screen.queryByText(problem)).not.toBeInTheDocument();
    type('1.234');
    fireEvent.blur(box);
    expect(screen.queryByText(problem)).not.toBeInTheDocument();
  });

  describe('that cannot be read', () => {
    const PROBLEM = 'Chưa đọc được thành số, nộp như vậy sẽ bị tính là sai.';
    const enter = () => fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    const isAt = (n: number) => screen.queryByRole('group', { name: `Câu ${n}` }) !== null;

    it.each([
      ['Enter', enter],
      ['"Sau"', () => click('Sau')],
    ])('stays for the first %s and goes on with the second', async (_, goOn) => {
      await openQuiz(null, NUMBER);
      type('5 cm');
      goOn();
      expect(isAt(1)).toBe(true);
      expect(screen.getByText(PROBLEM)).toBeInTheDocument();
      // Another text that cannot be read is another mistake.
      type('5 kg');
      goOn();
      expect(isAt(1)).toBe(true);
      goOn();
      await question(2);
      click('Trước');
      await question(1);
      goOn();
      await question(2);
    });

    it('takes two clicks with a mouse, which leaves the field first', async () => {
      await openQuiz(null, NUMBER);
      const user = userEvent.setup();
      await user.type(screen.getByRole('textbox'), '5 cm');
      await user.click(button('Sau'));
      expect(isAt(1)).toBe(true);
      expect(screen.getByText(PROBLEM)).toBeInTheDocument();
      await user.click(button('Sau'));
      await question(2);
    });

    it('does not hold back an empty field, a number, or a typed answer', async () => {
      await openQuiz(null, { 'GET /api/lessons/{l}/quiz': quizOf(null, { questions: [typed('q-1', { type: 'NumberAnswer' }), typed('q-2'), typed('q-3', { type: 'NumberAnswer' }), typed('q-4')] }) });
      click('Sau');
      await question(2);
      type('5 cm');
      click('Sau');
      await question(3);
      type('1.234');
      click('Sau');
      await question(4);
    });

    it('does not hold back "Trước", the list of questions and submitting', async () => {
      const { posts } = await openQuiz(null, { 'GET /api/lessons/{l}/quiz': quizOf(null, { questions: [typed('q-1'), typed('q-2', { type: 'NumberAnswer' })] }) });
      click('Sau');
      await question(2);
      type('5 cm');
      click('Trước');
      await question(1);
      fireEvent.click(grid().getByRole('button', { name: /^Câu 2/ }));
      await question(2);
      // The last question: the button submits.
      click('Nộp bài');
      submit();
      await waitFor(() => expect(posts()).toBe(1));
    });
  });
});

describe('Draft of a timed attempt', () => {
  it('keeps the question shown and the flags over a reload', async () => {
    const page = await openQuiz(10);
    click('Sau');
    click('Đánh dấu xem lại');
    expect(stored()).toMatchObject({ current: 'q-2', flagged: ['q-2'] });
    page.unmount();

    openApp(quizPath(), 10);
    await question(2);
    expect(button('Đánh dấu xem lại')).toHaveAttribute('aria-pressed', 'true');
    click('Đánh dấu xem lại');
    expect(stored()!.flagged).toEqual([]);
  });

  it.each([
    ['was made before there were flags', { current: undefined, flagged: undefined }],
    ['has broken values there', { current: 5, flagged: 'q-1' }],
    ['was at a question that is gone', { current: 'q-9', flagged: ['q-9'] }],
  ])('resumes at the first blank question when it %s', async (_, changes) => {
    store({ ...draftOf(), ...changes });
    openApp(quizPath(), 10);
    await question(2);
    expect(button('Đã làm 1/3')).toBeInTheDocument();
    expect(grid().queryByText(/đang đánh dấu/)).not.toBeInTheDocument();
    fireEvent.click(grid().getByRole('button', { name: /^Câu 1/ }));
    expect(screen.getByRole('textbox')).toHaveValue('saved');
  });
});

describe('Leaving the quiz', () => {
  it.each([
    ['Back', () => back()],
    ['"Thoát"', async () => click('Thoát')],
  ])('%s asks when answers without a time limit cannot be kept', async (_, leave) => {
    await openQuiz();
    blockStorage();
    type('a');
    await leave();
    expect(await leaveDialog()).toHaveTextContent('Trình duyệt này không lưu được bài làm. Rời đi thì câu trả lời sẽ mất.');
    click('Ở lại');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe(quizPath());
    expect(screen.getByRole('textbox')).toHaveValue('a');

    await leave();
    await leaveDialog();
    click('Thoát quiz');
    expect((await findQuizBox()).getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(lessonPath());
  });

  it.each([
    ['Back', () => back()],
    ['"Thoát"', async () => click('Thoát')],
  ])('%s keeps answers without a time limit, and the lesson offers to go on or to start over', async (_, leave) => {
    await openQuiz();
    type('a');
    await leave();
    const box = await findQuizBox();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(box.getByText('Đang làm dở, đã trả lời 1/3 câu.')).toBeInTheDocument();
    expect(box.queryByRole('timer')).not.toBeInTheDocument();
    fireEvent.click(box.getByRole('link', { name: 'Làm tiếp' }));
    await question(1);
    expect(screen.getByRole('textbox')).toHaveValue('a');

    await leave();
    await findQuizBox();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    click('Làm lại từ đầu');
    expect(stored()!.answers).toEqual({ 'q-1': 'a' });
    confirm.mockReturnValue(true);
    click('Làm lại từ đầu');
    await question(1);
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(stored()).toBeNull();
  });

  it('does not ask when nothing was answered', async () => {
    await openQuiz();
    click('Thoát');
    expect(await findQuizBox()).toBeTruthy();
  });

  it('says that the clock goes on, and the lesson then offers to go on too', async () => {
    await openQuiz(10);
    type('a');
    await back();
    expect(await leaveDialog()).toHaveTextContent('Đồng hồ vẫn chạy, bài làm được giữ trên máy này.');
    click('Thoát quiz');
    const box = await findQuizBox();
    expect(box.getByRole('timer')).toBeInTheDocument();
    fireEvent.click(box.getByRole('link', { name: 'Làm tiếp' }));
    await question(1);
    expect(screen.getByRole('textbox')).toHaveValue('a');
  });

  it('asks in place of the question grid, not on top of it', async () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    const actor = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await openQuiz(10);
    type('a');
    const opener = button(/^Đã làm/);
    await actor.click(opener);
    await back();
    const dialog = await leaveDialog();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    // It is on the screen a moment before it takes the focus.
    await waitFor(() => expect(dialog).toHaveFocus());
    const stops: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      await actor.tab();
      stops.push(document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent);
    }
    expect(stops).toEqual(['Đóng hộp thoại', 'Ở lại', 'Thoát quiz']);

    await actor.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Thoát khỏi quiz?' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Bảng câu hỏi' })).toBeInTheDocument();
    await actor.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(window.location.pathname).toBe(quizPath());
  });

  it.each([
    ['"Thoát" with nothing to lose', null, async () => button('Thoát')],
    ['"Thoát quiz" after "Thoát"', 10, async () => {
      type('a');
      click('Thoát');
      return button('Thoát quiz');
    }],
    ['"Thoát quiz" after Back', 10, async () => {
      type('a');
      await back();
      await leaveDialog();
      return button('Thoát quiz');
    }],
    ['"Về bài học"', null, async () => {
      submit();
      return screen.findByRole('button', { name: 'Về bài học' });
    }],
  ])('goes back only one page on a double click on %s', async (_, limit, open) => {
    await openQuiz(limit);
    const target = await open();
    // Counted, because jsdom goes back only one page for two calls in a row.
    const go = vi.spyOn(window.history, 'go');
    fireEvent.click(target);
    // Going back takes a moment: the button is still there.
    expect(target).toBeInTheDocument();
    fireEvent.click(target);
    await pass(500);
    expect(go).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe(lessonPath());
    expect(await findQuizBox()).toBeTruthy();
  });

  it('goes to the lesson when the quiz was opened by its address', async () => {
    openApp(quizPath());
    await question(1);
    click('Thoát');
    await findQuizBox();
    expect(window.location.pathname).toBe(lessonPath());
  });

  it('tells the truth when the browser cannot keep a timed attempt', async () => {
    await openQuiz(10);
    blockStorage();
    type('a');
    click('Thoát');
    expect(await leaveDialog()).toHaveTextContent('Trình duyệt này không lưu được bài làm. Rời đi thì câu trả lời sẽ mất.');
  });

  it('warns before the tab is closed only while answers would be lost', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await openQuiz();
    type('a');
    expect(closing()).toBe(false);
    blockStorage();
    type('ab');
    expect(closing()).toBe(true);
    submit();
    await screen.findByText(/Chưa đạt/);
    expect(closing()).toBe(false);
  });

  it.each([null, 10])('never holds up the way to the login page (limit: %s)', async (limit) => {
    await openQuiz(limit);
    type('a');
    act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
    expect(await screen.findByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('follows a logout in another tab without asking', async () => {
    await openQuiz();
    type('a');
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    tellStorage(TOKEN_STORAGE_KEY);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows that access to the course was lost without asking', async () => {
    let isLost = false;
    await openQuiz(null, { 'GET /api/lessons/{l}': () => (isLost ? problem(403, 'Hết quyền.')() : lessonOf(null)) });
    type('a');
    isLost = true;
    await pass(MINUTE);
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    expect(await screen.findByText('Không thể mở bài học')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['question grid', async () => void grid()],
    ['question about leaving', async () => {
      await back();
      await leaveDialog();
    }],
  ])('closes the %s when the time is over', async (_, open) => {
    const sending = pending();
    const page = await openQuiz(10, { [POST]: () => sending.promise });
    type('a');
    await pass(9 * MINUTE);
    await open();
    await pass(MINUTE + 1000);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Đã hết giờ. Đang nộp bài...')).toBeInTheDocument();
    expect(window.location.pathname).toBe(quizPath());
    expect(page.posts()).toBe(1);
  });
});

describe('Result', () => {
  const openResult = async (result: QuizAttemptResult = failed, extra: Partial<LessonDetail> = {}) => {
    const page = await openQuiz(null, { [POST]: result, 'GET /api/lessons/{l}': lessonOf(null, extra) });
    type('a');
    click('Sau');
    click('Sau');
    fireEvent.click(screen.getByRole('radio', { name: 'A. one' }));
    submit();
    await screen.findByText(/Đúng \d\/3 câu/);
    return page;
  };
  /** The numbers that can be opened. */
  const shown = () =>
    screen.getAllByRole('button', { name: /^Câu \d+, / }).map((cell) => cell.getAttribute('aria-label'));
  const opened = () => within(screen.getByRole('dialog'));

  it('filters by wrong and blank, with counts that match the numbers', async () => {
    await openResult();
    expect(shown()).toEqual(['Câu 1, đúng', 'Câu 2, bỏ trống', 'Câu 3, sai']);
    click('Sai (1)');
    expect(shown()).toEqual(['Câu 3, sai']);
    click('Bỏ trống (1)');
    expect(shown()).toEqual(['Câu 2, bỏ trống']);
    expect(button('Bỏ trống (1)')).toHaveAttribute('aria-pressed', 'true');
    click('Đúng (1)');
    expect(shown()).toEqual(['Câu 1, đúng']);
    click('Tất cả (3)');
    expect(shown()).toHaveLength(3);
  });

  it('shows the options, the own and the right answer, the explanation and the passage', async () => {
    await openResult();
    click('Câu 1, đúng');
    expect(opened().getByText('a')).toBeInTheDocument();
    expect(opened().queryByRole('region', { name: 'Bài đọc' })).not.toBeInTheDocument();
    fireEvent.click(opened().getByRole('button', { name: 'Sau' }));
    expect(opened().getByText('b / bb')).toBeInTheDocument();
    expect(opened().getByText('Because')).toBeInTheDocument();
    fireEvent.click(opened().getByRole('button', { name: 'Sau' }));
    expect(opened().getAllByRole('listitem').map((li) => li.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'A. one Bạn chọn', 'B. two Đáp án đúng', 'C. three',
    ]);
    expect(opened().getByRole('region', { name: 'Bài đọc' })).toHaveTextContent('The passage');
    expect(screen.queryByRole('button', { name: 'Bài tiếp theo' })).not.toBeInTheDocument();
  });

  it('leads to the next lesson, and Back from there does not open the quiz again', async () => {
    await openResult(passed);
    click('Bài tiếp theo');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bài 2' })).toBeInTheDocument();
    await back();
    expect(await screen.findByRole('heading', { level: 1, name: 'Bài 1' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(lessonPath());
  });

  it('leads back to the course after the last lesson', async () => {
    await openResult(passed, { nextLessonId: null, nextLessonTitle: null });
    click('Về khóa học');
    await waitFor(() => expect(window.location.pathname).toBe(`/courses/${uid('c')}`));
  });
});

describe('Quiz box in the lesson', () => {
  const UNKNOWN =
    'Bài đã hết giờ và chưa thấy kết quả. Nếu tab khác đang nộp, hãy đợi tab đó xong rồi mới nộp lại.';

  it('waits again for the other tab in the next attempt, on the same open page', async () => {
    store(draftOf({ deadline: START - 1000, sent: true }));
    openApp(lessonPath(), 10);
    await findQuizBox();
    await pass(6000);
    expect(quizBox().getByText(UNKNOWN)).toBeInTheDocument();
    otherTab(null);
    expect(quizBox().getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();

    otherTab(draftOf({ deadline: Date.now() + 30_000 }));
    expect(quizBox().getByRole('link', { name: 'Làm tiếp' })).toBeInTheDocument();
    await pass(31_000);
    expect(quizBox().getByText('Đã hết giờ. Đang kiểm tra bài làm...')).toBeInTheDocument();
    expect(quizBox().queryByText(UNKNOWN)).not.toBeInTheDocument();
  });

  it('forgets that an attempt ran out blank when the next one starts, on the same open page', async () => {
    const BLANK = /bạn chưa trả lời câu nào/;
    store(draftOf({ deadline: START - 1000, answers: {} }));
    openApp(lessonPath(), 10);
    await findQuizBox();
    await pass(6000);
    expect(quizBox().getByText(BLANK)).toBeInTheDocument();

    otherTab(draftOf({ deadline: Date.now() + MINUTE }));
    expect(quizBox().queryByText(BLANK)).not.toBeInTheDocument();
    otherTab(null);
    expect(quizBox().getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(quizBox().queryByText(BLANK)).not.toBeInTheDocument();
  });

  it('shows the size, the pass mark, the limit and the best score', async () => {
    openApp(lessonPath(), 10, { 'GET /api/lessons/{l}': lessonOf(10, {}, 60) });
    const text = (await findQuizBox()).getByText(/3 câu/);
    expect(text).toHaveTextContent('3 câu · Đạt từ 80% · 10 phút · Điểm cao nhất của bạn: 60%');
  });

  it('moves to the quiz page when the time runs out while reading, and submits once', async () => {
    const page = await openQuiz(10);
    type('a');
    click('Thoát');
    click('Thoát quiz');
    (await findQuizBox()).getByRole('link', { name: 'Làm tiếp' });
    await pass(10 * MINUTE);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    expect(window.location.pathname).toBe(quizPath());
    expect(page.posts()).toBe(1);
    expect(stored()).toBeNull();
  });

  it('submits an attempt found after its time, once no other tab does', async () => {
    store(draftOf({ deadline: START - MINUTE }));
    const page = openApp(lessonPath(), 10);
    expect((await findQuizBox()).getByText('Đã hết giờ. Đang kiểm tra bài làm...')).toBeInTheDocument();
    expect(page.posts()).toBe(0);
    await pass(6000);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    expect(page.posts()).toBe(1);
  });

  it('leaves the attempt to the other tab that submits it, and shows the new score', async () => {
    let best: number | null = null;
    store(draftOf({ deadline: START + 30_000 }));
    const page = openApp(lessonPath(), 10, { 'GET /api/lessons/{l}': () => lessonOf(10, {}, best) });
    (await findQuizBox()).getByRole('link', { name: 'Làm tiếp' });
    // Only read, or the other tab would lose it.
    expect(stored()!.owner).toBe('other tab');
    await pass(31_000);
    expect(quizBox().getByText('Đã hết giờ. Đang kiểm tra bài làm...')).toBeInTheDocument();
    best = 70;
    // The news of it does not even arrive.
    localStorage.removeItem(key());
    await pass(6000);
    expect(await screen.findByText(/Điểm cao nhất của bạn: 70%/)).toBeInTheDocument();
    expect(quizBox().getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(lessonPath());
    expect(page.posts()).toBe(0);
  });

  it('does not take over from a tab that is still sending, and follows it when it is done', async () => {
    let best: number | null = null;
    store(draftOf({ deadline: START - 1000, sent: true }));
    const page = openApp(lessonPath(), 10, { 'GET /api/lessons/{l}': () => lessonOf(10, {}, best) });
    await findQuizBox();
    await pass(6000);
    expect(window.location.pathname).toBe(lessonPath());
    expect(quizBox().getByText(UNKNOWN)).toBeInTheDocument();
    best = 70;
    localStorage.removeItem(key());
    tellStorage(key());
    expect(await screen.findByText(/Điểm cao nhất của bạn: 70%/)).toBeInTheDocument();
    expect(page.posts()).toBe(0);
  });

  it('does not move, and submits only on a click, when submitting was tried before', async () => {
    store(draftOf({ deadline: START - MINUTE, sent: true }));
    const page = openApp(lessonPath(), 10);
    await findQuizBox();
    await pass(6000);
    expect(quizBox().getByText(UNKNOWN)).toBeInTheDocument();
    fireEvent.click(quizBox().getByRole('link', { name: 'Nộp lại' }));
    await screen.findByRole('button', { name: 'Nộp lại' });
    expect(page.posts()).toBe(0);
    click('Nộp lại');
    await screen.findByText(/Chưa đạt/);
    expect(page.posts()).toBe(1);
  });

  it('moves by itself only once per attempt, also when the quiz did not load and after a reload', async () => {
    store(draftOf({ deadline: START - MINUTE }));
    const routes = { 'GET /api/lessons/{l}/quiz': problem(429) };
    const page = openApp(lessonPath(), 10, routes);
    await findQuizBox();
    await pass(6000);
    expect(await screen.findByText('Quá nhiều yêu cầu.')).toBeInTheDocument();
    expect(window.location.pathname).toBe(quizPath());

    const staysNow = async () => {
      await findQuizBox();
      await pass(6000);
      expect(quizBox().getByRole('link', { name: 'Nộp lại' })).toBeInTheDocument();
      expect(window.location.pathname).toBe(lessonPath());
    };
    click('Thoát');
    await staysNow();
    page.unmount();
    openApp(lessonPath(), 10, routes);
    await staysNow();
    expect(stored()).not.toBeNull();
  });

  it('remembers over a reload that it has moved, per attempt', async () => {
    const load = async () => {
      vi.resetModules();
      return (await import('@/lib/quizDraft')).isFirstLateVisit;
    };
    expect((await load())(key(), START)).toBe(true);
    const afterReload = await load();
    expect(afterReload(key(), START)).toBe(false);
    expect(afterReload(key(), START + MINUTE)).toBe(true);
  });

  it('only says so when the time ran out without an answer', async () => {
    store(draftOf({ deadline: START - MINUTE, answers: { 'q-1': ' ' } }));
    const page = openApp(lessonPath(), 10);
    await findQuizBox();
    await pass(6000);
    expect(quizBox().getByText('Đã hết giờ, bạn chưa trả lời câu nào nên bài không được nộp.')).toBeInTheDocument();
    expect(quizBox().getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(lessonPath());
    expect(stored()).toBeNull();
    expect(page.posts()).toBe(0);
  });
});

describe('Submitting by hand with a limit', () => {
  it('a blank attempt: another tab does not say that it was not submitted, and leaves it alone', async () => {
    const page = await openQuiz(10, { [POST]: () => pending().promise });
    await pass(9 * MINUTE + 58_000);
    submit();
    await waitFor(() => expect(page.posts()).toBe(1));
    page.unmount();

    await openFreshApp(lessonPath());
    await findQuizBox();
    await pass(4000);
    await pass(6000);
    expect(quizBox().getByText(/chưa thấy kết quả/)).toBeInTheDocument();
    expect(quizBox().queryByText(/bài không được nộp/)).not.toBeInTheDocument();
    expect(stored()).toMatchObject({ sent: true });
    expect(page.posts()).toBe(1);
  });

  it('just before the end, then leaving: another tab leaves the attempt alone while it is being sent', async () => {
    const page = await openQuiz(10, { [POST]: () => pending().promise });
    type('a');
    await pass(9 * MINUTE + 58_000);
    submit();
    await waitFor(() => expect(page.posts()).toBe(1));
    click('Thoát');
    await findQuizBox();
    page.unmount();

    await openFreshApp(lessonPath());
    await findQuizBox();
    await pass(4000);
    // More than the time it waits for the other tab.
    await pass(6000);
    expect(stored()).toMatchObject({ sent: true });
    expect(quizBox().getByText(/chưa thấy kết quả/)).toBeInTheDocument();
    expect(window.location.pathname).toBe(lessonPath());
    expect(page.posts()).toBe(1);
  });

  it.each([false, true])('failed with time left: still submits by itself once at the end (left the page: %s)', async (isGone) => {
    const page = await openQuiz(10, { [POST]: inTurn(problem(429), () => failed) });
    type('a');
    submit();
    await screen.findByText('Quá nhiều yêu cầu.');
    expect(stored()!.sent).toBe(false);
    if (isGone) {
      click('Thoát');
      click('Thoát quiz');
      await findQuizBox();
    }
    await pass(10 * MINUTE + 1000);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    await pass(MINUTE);
    expect(page.posts()).toBe(2);
  });

  it('failed after the page was left, with time left: still submits by itself once at the end', async () => {
    const sending = pending();
    const page = await openQuiz(10, { [POST]: inTurn(() => sending.promise, () => failed) });
    type('a');
    submit();
    await waitFor(() => expect(page.posts()).toBe(1));
    click('Thoát');
    await findQuizBox();
    sending.resolve(problem(429)());
    await findLink('Làm tiếp');
    await pass(10 * MINUTE + 1000);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    expect(page.posts()).toBe(2);
  });

  it('and reloading the page with time left: goes on, and submits by itself once at the end', async () => {
    const page = await openQuiz(10, { [POST]: inTurn(() => pending().promise, () => failed) });
    type('a');
    submit();
    await waitFor(() => expect(page.posts()).toBe(1));
    page.unmount();

    await openFreshApp(quizPath());
    await question(1);
    expect(screen.getByRole('textbox')).toHaveValue('a');
    await pass(10 * MINUTE + 1000);
    expect(await screen.findByText(/Đã hết giờ\. Chưa đạt/)).toBeInTheDocument();
    await pass(MINUTE);
    expect(page.posts()).toBe(2);
  });
});

describe('Leaving while the attempt is being sent', () => {
  it.each([
    ['by hand, no limit', null, false],
    ['by hand, with a limit', 10, false],
    ['because the time is over', 10, true],
  ])('says so in the lesson and then shows the score: %s', async (_, limit, isLate) => {
    const sending = pending();
    let best: number | null = null;
    const page = await openQuiz(limit, { [POST]: () => sending.promise, 'GET /api/lessons/{l}': () => lessonOf(limit, {}, best) });
    type('a');
    if (isLate) await pass(10 * MINUTE + 1000);
    else submit();
    await waitFor(() => expect(page.posts()).toBe(1));

    click('Thoát');
    const box = await findQuizBox();
    expect(box.getByText('Đang nộp bài...')).toBeInTheDocument();
    expect(box.queryByRole('link')).not.toBeInTheDocument();

    // The other button of the lesson leads nowhere now: a second attempt could be sent.
    fireEvent.click(await findLink('Làm quiz'));
    expect((await findQuizBox()).getByText('Đang nộp bài...')).toBeInTheDocument();

    best = 33;
    sending.resolve(failed);
    expect(await screen.findByText(/Điểm cao nhất của bạn: 33%/)).toBeInTheDocument();
    expect(quizBox().getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(page.posts()).toBe(1);
    expect(stored()).toBeNull();
  });

  it('says that it failed without a limit, and goes on with the answers', async () => {
    const sending = pending();
    const page = await openQuiz(null, { [POST]: inTurn(() => sending.promise, () => failed) });
    type('a');
    submit();
    click('Thoát');
    await findQuizBox();
    sending.resolve(problem(429)());
    expect(await screen.findByText('Quá nhiều yêu cầu. Câu trả lời của bạn vẫn được giữ.')).toBeInTheDocument();
    // Not even after a long time.
    await pass(60 * MINUTE);
    expect(page.posts()).toBe(1);
    fireEvent.click(quizBox().getByRole('link', { name: 'Làm tiếp' }));
    await question(1);
    submit();
    await screen.findByText(/Chưa đạt/);
    const [first, second] = page.calls.filter((c) => c.method === 'POST').map((c) => c.body as { clientId: string });
    // The server may have graded the first one: the same code tells it that this is the same attempt.
    expect(second).toEqual(first);
  });

  it('says that it failed, and that the answers are gone when the browser could not keep them', async () => {
    const sending = pending();
    await openQuiz(null, { [POST]: () => sending.promise });
    blockStorage();
    type('a');
    submit();
    click('Thoát');
    expect(await leaveDialog()).toHaveTextContent('Bài đang được nộp.');
    click('Thoát quiz');
    await findQuizBox();
    sending.resolve(problem(429)());
    expect(await screen.findByText(/Quá nhiều yêu cầu\. Câu trả lời lần đó không còn/)).toBeInTheDocument();

    // Old news once the quiz was opened again.
    fireEvent.click(quizBox().getByRole('link', { name: 'Làm quiz' }));
    await question(1);
    click('Thoát');
    expect((await findQuizBox()).getByRole('link', { name: 'Làm quiz' })).toBeInTheDocument();
    expect(screen.queryByText(/Quá nhiều yêu cầu/)).not.toBeInTheDocument();
  });

  it('says that it failed with time left, until the quiz is opened again', async () => {
    const sending = pending();
    await openQuiz(10, { [POST]: () => sending.promise });
    type('a');
    submit();
    click('Thoát');
    await findQuizBox();
    sending.resolve(problem(429)());
    expect(await screen.findByText('Quá nhiều yêu cầu. Câu trả lời của bạn vẫn được giữ.')).toBeInTheDocument();

    fireEvent.click(quizBox().getByRole('link', { name: 'Làm tiếp' }));
    await question(1);
    click('Thoát');
    click('Thoát quiz');
    expect((await findQuizBox()).getByRole('link', { name: 'Làm tiếp' })).toBeInTheDocument();
    expect(screen.queryByText(/Quá nhiều yêu cầu/)).not.toBeInTheDocument();
  });

  it('does not say that it failed once another tab has the attempt', async () => {
    const sending = pending();
    await openQuiz(10, { [POST]: () => sending.promise });
    type('a');
    submit();
    click('Thoát');
    await findQuizBox();
    sending.resolve(problem(429)());
    await screen.findByText(/Quá nhiều yêu cầu/);
    otherTab({ ...stored()!, owner: 'other tab' });
    expect(screen.queryByText(/Quá nhiều yêu cầu/)).not.toBeInTheDocument();
    expect(quizBox().getByRole('link', { name: 'Làm tiếp' })).toBeInTheDocument();
  });

  it('does not move or send again when it failed after the time was over', async () => {
    const sending = pending();
    const page = await openQuiz(10, { [POST]: () => sending.promise });
    type('a');
    await pass(9 * MINUTE + 50_000);
    submit();
    await waitFor(() => expect(page.posts()).toBe(1));
    click('Thoát');
    await findQuizBox();
    await pass(20_000);
    expect(quizBox().getByText('Đang nộp bài...')).toBeInTheDocument();
    sending.resolve(problem(429)());
    expect((await screen.findByRole('link', { name: 'Nộp lại' }))).toBeInTheDocument();
    expect(quizBox().getByText('Quá nhiều yêu cầu. Câu trả lời của bạn vẫn được giữ.')).toBeInTheDocument();
    await pass(6000);
    expect(window.location.pathname).toBe(lessonPath());
    expect(page.posts()).toBe(1);
  });
});

describe('Session', () => {
  it('leaves the page before logging out from that notice, so the next user is not sent there', async () => {
    openApp(quizPath(), null, { 'GET /api/auth/me': problem(503, 'Chưa sẵn sàng.') });
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(window.history.state?.usr ?? null).toBeNull();
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('says why the quiz page is empty when the session cannot be checked, and tries again', async () => {
    let isAwake = false;
    store(draftOf({ owner: 'before the reload' }));
    openApp(quizPath(), 10, { 'GET /api/auth/me': () => (isAwake ? user() : problem(503, 'Chưa sẵn sàng.')()) });
    expect(await screen.findByText(/Chưa kết nối được để mở phiên đăng nhập của bạn\./)).toBeInTheDocument();
    isAwake = true;
    click('Thử lại');
    await question(2);
    expect(button('Đã làm 1/3')).toBeInTheDocument();
    expect(screen.queryByText(/Chưa kết nối được/)).not.toBeInTheDocument();
  });
});
