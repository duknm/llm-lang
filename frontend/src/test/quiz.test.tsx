// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hai ca kiểm focus chờ focus tới, vì effect có thể chạy sau khi chữ đã hiện
// 2026-12-30: bài nộp có mã lượt làm
// 2026-12-29: xóa câu đã có nội dung thì đồng ý ở hộp hỏi
// 2026-12-29: kết quả là lưới số câu, mở từng câu; trình soạn quiz là một trang, mỗi lần mở một câu
// 2026-12-29: mở cửa sổ quiz từ tab Quiz của bài
// 2026-12-28: theo màn làm quiz riêng: mở từ bài học, trả lời từng câu, nộp trong bảng câu hỏi
// 2026-12-28: theo tên nút mới của trang bài học (một cụm chuyển bài)
// 2026-12-28: thêm ca quiz bị xóa trước khi câu hỏi tải xong
// 2026-12-24: thêm ca cảnh báo câu bỏ trống biến mất khi có kết quả
// 2026-12-23: trang Quản lý không còn tải danh sách người học
// 2026-12-23: bài học có language, words; câu quiz quản lý có wordText
// 2026-12-23: thêm ca tải lại bài học hoặc đề bị lỗi, ngưỡng đã chấm, version của quiz
// 2026-12-23: tạo file

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { findVoice } from '@/lib/speech';
import { fakeApi } from '@/test/fakeApi';
import { openRow, prompts } from '@/test/quizEditor';
import type { CourseDetail, LessonDetail, ManageQuiz, Quiz, QuizAttemptResult, User } from '@/types/api';

const user = (role: User['role']): User => ({
  id: 'u-1',
  email: 'user@example.test',
  displayName: 'Moi',
  role,
  createdAt: '2026-01-01T00:00:00Z',
});

const chinese = {
  code: 'zh',
  name: 'Tiếng Trung',
  nativeName: '中文',
  direction: 'ltr',
  fontFamily: 'Noto Sans SC',
  ttsLocale: 'zh-CN',
};

// App keeps one query cache for the whole file, so every test opens a lesson and a course of its own.
let testNumber = 0;
const lessonId = () => `lesson-${testNumber}`;
const slug = () => `course-${testNumber}`;

const course = (): CourseDetail => ({
  id: 'c-1',
  ownerId: 'u-1',
  ownerName: 'Miz',
  slug: slug(),
  title: 'Khóa HSK',
  description: '',
  level: 'Beginner',
  languageCode: 'zh',
  languageName: 'Tiếng Trung',
  track: 'HSK',
  status: 'Published',
  orderIndex: 1,
  chapterCount: 1,
  lessonCount: 2,
  completedLessons: 0,
  progressPercent: 0,
  isEnrolled: true,
  sequentialLock: true,
  chapters: [
    {
      id: 'ch-1',
      courseId: 'c-1',
      title: 'Chương 1',
      orderIndex: 1,
      lessons: [{ id: lessonId(), chapterId: 'ch-1', title: 'Bài 1', orderIndex: 1, isCompleted: false }],
    },
  ],
});

const lesson = (overrides: Partial<LessonDetail> = {}): LessonDetail => ({
  id: lessonId(),
  chapterId: 'ch-1',
  courseId: 'c-1',
  courseSlug: slug(),
  courseTitle: 'Khóa HSK',
  chapterTitle: 'Chương 1',
  title: 'Bài 1',
  contentMarkdown: 'Nội dung',
  orderIndex: 1,
  quiz: { questionCount: 2, passPercent: 80, bestScorePercent: null },
  language: chinese,
  words: [],
  isCompleted: false,
  nextLessonId: 'l-2',
  nextLessonTitle: 'Bài 2',
  ...overrides,
});

const quiz: Quiz = {
  passPercent: 80,
  language: chinese,
  questions: [
    { id: 'q-1', type: 'SingleChoice', prompt: 'Nghe và chọn', audioText: '你好', options: ['你好', '再见'] },
    { id: 'q-2', type: 'TypedAnswer', prompt: 'Gõ pinyin của 你', audioText: null, options: [] },
  ],
};

const attempt = (passed: boolean, passPercent = 80): QuizAttemptResult => ({
  correctCount: passed ? 2 : 1,
  totalCount: 2,
  scorePercent: passed ? 100 : 50,
  passPercent,
  passed,
  results: [
    { questionId: 'q-1', isCorrect: true, correctAnswers: ['你好'], explanation: null },
    { questionId: 'q-2', isCorrect: passed, correctAnswers: ['nǐ'], explanation: 'Thanh 3' },
  ],
});

/** Opens the lesson. `routes` override the defaults; "{id}" stands for the lesson id. */
async function openLesson(routes: Record<string, unknown> = {}) {
  setStoredToken('jwt');
  const overrides = Object.fromEntries(
    Object.entries(routes).map(([key, route]) => [key.replace('{id}', lessonId()), route])
  );
  const calls = fakeApi({
    'GET /api/auth/me': user('Learner'),
    [`GET /api/courses/${slug()}`]: course(),
    [`GET /api/lessons/${lessonId()}`]: lesson(),
    [`GET /api/lessons/${lessonId()}/quiz`]: quiz,
    ...overrides,
  });
  window.history.pushState({}, '', `/lessons/${lessonId()}`);
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Bài 1' });
  return calls;
}

/** From the lesson to the page of its quiz. */
async function openQuiz(routes?: Record<string, unknown>) {
  const calls = await openLesson(routes);
  fireEvent.click(screen.getAllByRole('link', { name: 'Làm quiz' })[0]);
  return calls;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const option = (name = 'A. 你好') => screen.findByRole('radio', { name });
/** By way of the question grid, where the button to submit is. */
const openGrid = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /^Đã làm/ }));
  return within(screen.getByRole('dialog', { name: 'Bảng câu hỏi' }));
};
const submit = async (name = 'Nộp bài') => fireEvent.click((await openGrid()).getByRole('button', { name }));

const posts = (calls: { method: string; path: string }[]) => calls.filter((c) => c.method === 'POST').map((c) => c.path);

beforeEach(() => {
  testNumber += 1;
});

describe('Lesson quiz', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('completes the lesson when the quiz is passed', async () => {
    const actor = userEvent.setup();
    let passed = false;
    const calls = await openQuiz({
      'GET /api/lessons/{id}': () => lesson({ isCompleted: passed }),
      'POST /api/lessons/{id}/quiz/attempts': () => {
        passed = true;
        return attempt(true);
      },
    });

    await actor.click(await option());
    await actor.click(button('Sau'));
    await actor.type(screen.getByRole('textbox', { name: 'Câu trả lời cho câu 2' }), 'nǐ');
    const coursesLoaded = calls.filter((c) => c.path === `/api/courses/${slug()}`).length;
    await submit();

    const status = await screen.findByText(/Bạn đã đạt quiz! Đúng 2\/2 câu \(100%\)/);
    await waitFor(() => expect(status).toHaveFocus());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      clientId: expect.any(String),
      answers: [
        { questionId: 'q-1', answer: '你好' },
        { questionId: 'q-2', answer: 'nǐ' },
      ],
    });
    await actor.click(button('Về bài học'));
    expect(await screen.findByText('Đã hoàn thành bài học')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Bài sau/ })).toBeInTheDocument();
    expect(calls.filter((c) => c.path === `/api/courses/${slug()}`).length).toBeGreaterThan(coursesLoaded);
    expect(posts(calls)).toEqual([`/api/lessons/${lessonId()}/quiz/attempts`]);
  });

  it('shows what was wrong after a failed attempt and lets the learner start over', async () => {
    const actor = userEvent.setup();
    const calls = await openQuiz({ 'POST /api/lessons/{id}/quiz/attempts': attempt(false) });

    await actor.click(await option());
    const grid = await openGrid();
    expect(grid.getByText(/Còn 1 câu chưa trả lời/)).toBeInTheDocument();
    expect(posts(calls)).toEqual([]);
    await actor.click(screen.getByRole('button', { name: 'Vẫn nộp bài' }));

    expect(await screen.findByText(/Chưa đạt, cần 80%\. Đúng 1\/2 câu \(50%\)/)).toBeInTheDocument();
    await actor.click(button('Câu 2, bỏ trống'));
    expect(screen.getByText('nǐ')).toBeInTheDocument();
    expect(screen.getByText('Thanh 3')).toBeInTheDocument();
    await actor.click(button('Đóng hộp thoại'));
    expect(screen.queryByRole('button', { name: 'Về khóa học' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bài tiếp theo' })).not.toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Làm lại' }));
    expect(await option()).not.toBeChecked();
    expect(await option()).toBeEnabled();
    expect(button('Đã làm 0/2')).toBeEnabled();
    expect(posts(calls)).toHaveLength(1);
  });

  it('warns about blank answers only until there is a result, and again after starting over', async () => {
    const actor = userEvent.setup();
    const calls = await openQuiz({ 'POST /api/lessons/{id}/quiz/attempts': attempt(false) });
    const answerOnlyTheFirst = async () => {
      await actor.click(await option());
      await openGrid();
    };

    await answerOnlyTheFirst();
    expect(screen.getByText(/Còn 1 câu chưa trả lời/)).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Vẫn nộp bài' }));
    expect(await screen.findByText(/Chưa đạt, cần 80%/)).toBeInTheDocument();
    expect(screen.queryByText(/câu chưa trả lời/)).not.toBeInTheDocument();

    await actor.click(screen.getByRole('button', { name: 'Làm lại' }));
    expect(await option()).not.toBeChecked();
    expect(screen.queryByText(/câu chưa trả lời/)).not.toBeInTheDocument();
    await answerOnlyTheFirst();
    expect(screen.getByText(/Còn 1 câu chưa trả lời/)).toBeInTheDocument();
    expect(posts(calls)).toHaveLength(1);
  });

  const quizBox = () => screen.getByRole('region', { name: 'Quiz cuối bài' });
  const mainButton = () =>
    within(screen.getByRole('navigation', { name: 'Chuyển bài' })).getByRole('link', { name: 'Làm quiz' });

  it.each([
    ['main button', {}, () => fireEvent.click(mainButton())],
    ['last lesson button', { nextLessonId: null, nextLessonTitle: null }, () => fireEvent.click(mainButton())],
    ['box below the lesson', {}, () => fireEvent.click(within(quizBox()).getByRole('link', { name: 'Làm quiz' }))],
    ['Alt + →', {}, () => fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })],
  ])('%s leads to the quiz instead of calling /complete', async (_, overrides, act) => {
    const calls = await openLesson({ 'GET /api/lessons/{id}': lesson(overrides) });
    await screen.findByText('Đã học 0/2 bài');
    expect(screen.queryByRole('button', { name: 'Đánh dấu đã học' })).not.toBeInTheDocument();

    act();

    expect(await option()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('group', { name: 'Câu 1' })).toHaveFocus());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(posts(calls)).toEqual([]);
    expect(window.location.pathname).toBe(`/lessons/${lessonId()}/quiz`);
  });

  it('keeps manual completion for a lesson without a quiz', async () => {
    await openLesson({ 'GET /api/lessons/{id}': lesson({ quiz: null }) });

    expect(screen.getByRole('button', { name: 'Đánh dấu đã học' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Quiz cuối bài' })).not.toBeInTheDocument();
  });

  it('shows the quiz when the author added it after the lesson was loaded', async () => {
    let quizAdded = false;
    await openLesson({
      'GET /api/lessons/{id}': () => lesson(quizAdded ? {} : { quiz: null }),
      'POST /api/lessons/{id}/complete': () => {
        quizAdded = true;
        return new Response(JSON.stringify({ detail: 'Bạn cần làm đạt quiz.' }), { status: 409 });
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã học' }));

    expect(await screen.findByText('Bạn cần làm đạt quiz.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Quiz cuối bài' })).toBeInTheDocument();
  });

  it('offers a reload when the quiz has changed, keeping answers that still apply', async () => {
    const actor = userEvent.setup();
    let changed = false;
    await openQuiz({
      'GET /api/lessons/{id}/quiz': () =>
        changed ? { ...quiz, questions: [quiz.questions[1], { ...quiz.questions[0], id: 'q-3' }] } : quiz,
      'POST /api/lessons/{id}/quiz/attempts': () => {
        changed = true;
        return new Response(JSON.stringify({ detail: 'Quiz vừa được cập nhật.' }), { status: 409 });
      },
    });

    await actor.click(await option());
    await actor.click(button('Sau'));
    await actor.type(screen.getByRole('textbox', { name: 'Câu trả lời cho câu 2' }), 'nǐ');
    await submit();
    expect(await screen.findByText('Quiz vừa được cập nhật.')).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Tải lại câu hỏi' }));

    expect(await screen.findByRole('textbox', { name: 'Câu trả lời cho câu 1' })).toHaveValue('nǐ');
    await actor.click(button('Sau'));
    expect(await option()).not.toBeChecked();
    expect(button('Nộp bài')).toBeInTheDocument();
  });

  it('shows an error with a retry when the quiz cannot be loaded', async () => {
    const actor = userEvent.setup();
    let broken = true;
    await openQuiz({
      'GET /api/lessons/{id}/quiz': () =>
        broken ? new Response(JSON.stringify({ detail: 'Không đọc được quiz.' }), { status: 403 }) : quiz,
    });

    expect(await screen.findByText('Không đọc được quiz.')).toBeInTheDocument();
    broken = false;
    await actor.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await option()).toBeInTheDocument();
  });

  it('lets the learner complete the lesson when the quiz was deleted before its questions came', async () => {
    let loads = 0;
    await openQuiz({
      'GET /api/lessons/{id}': () => (++loads === 1 ? lesson() : lesson({ quiz: null })),
      'GET /api/lessons/{id}/quiz': () => new Response(JSON.stringify({ detail: 'Không tìm thấy quiz.' }), { status: 404 }),
    });
    expect(await screen.findByText('Bài này không có quiz, hoặc quiz đã bị xóa.')).toBeInTheDocument();
    fireEvent.click(button('Về bài học'));
    expect(await screen.findByRole('button', { name: 'Đánh dấu đã học' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Quiz cuối bài' })).not.toBeInTheDocument();
  });

  it('does not keep loading the lesson when it still lists a quiz that is gone', async () => {
    const calls = await openQuiz({
      'GET /api/lessons/{id}/quiz': () => new Response(JSON.stringify({ detail: 'Không tìm thấy quiz.' }), { status: 404 }),
    });
    await screen.findByRole('button', { name: 'Tải lại' });
    const loads = () => calls.filter((c) => c.path === `/api/lessons/${lessonId()}`).length;
    await waitFor(() => expect(loads()).toBe(2));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(loads()).toBe(2);
  });

  it('uses the pass mark of the graded attempt, not the one loaded before', async () => {
    await openQuiz({ 'POST /api/lessons/{id}/quiz/attempts': attempt(false, 90) });

    await submit('Vẫn nộp bài');

    expect(await screen.findByText(/Chưa đạt, cần 90%/)).toBeInTheDocument();
  });

  /** Types an answer, then comes back to the window after the lesson went stale. */
  async function typeThenRefetchLesson(refetch: () => unknown) {
    const actor = userEvent.setup();
    let loaded = false;
    const calls = await openQuiz({
      'GET /api/lessons/{id}': () => {
        if (loaded) return refetch();
        loaded = true;
        return lesson();
      },
    });
    await actor.click(await screen.findByRole('button', { name: 'Sau' }));
    await actor.type(await screen.findByRole('textbox', { name: 'Câu trả lời cho câu 2' }), 'nǐ');
    const later = Date.now() + 60_000;
    vi.spyOn(Date, 'now').mockImplementation(() => later);
    fireEvent(window, new Event('visibilitychange'));
    return () => calls.filter((c) => c.path === `/api/lessons/${lessonId()}`).length;
  }

  it.each([
    ['network error', () => { throw new TypeError('Failed to fetch'); }],
    ['502', () => new Response('Bad gateway', { status: 502 })],
  ])('keeps the answers when a background reload of the lesson fails: %s', async (_, refetch) => {
    const requests = await typeThenRefetchLesson(refetch);

    // The first load, the reload and its one retry.
    await waitFor(() => expect(requests()).toBe(3), { timeout: 3000 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Không thể mở bài học')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Câu trả lời cho câu 2' })).toHaveValue('nǐ');
  });

  it.each([403, 404])('shows the error page when a background reload of the lesson answers %i', async (status) => {
    await typeThenRefetchLesson(() => new Response(JSON.stringify({ detail: 'Không mở được.' }), { status }));

    expect(await screen.findByText('Không thể mở bài học')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('cannot submit while questions reload, and keeps the answers when that fails', async () => {
    const actor = userEvent.setup();
    let answerReload: (response: unknown) => void = () => {};
    let loads = 0;
    const calls = await openQuiz({
      'GET /api/lessons/{id}/quiz': () => (++loads === 1 ? quiz : new Promise((resolve) => { answerReload = resolve; })),
      'POST /api/lessons/{id}/quiz/attempts': () =>
        new Response(JSON.stringify({ detail: 'Quiz vừa được cập nhật.' }), { status: 409 }),
    });
    const submitInVain = async () => {
      const submitButton = (await openGrid()).getByRole('button', { name: 'Nộp bài' });
      expect(submitButton).toBeDisabled();
      fireEvent.click(submitButton);
      await actor.keyboard('{Escape}');
    };
    const typed = () => screen.getByRole('textbox', { name: 'Câu trả lời cho câu 2' });

    await actor.click(await option());
    await actor.click(button('Sau'));
    // Enter on the last question leads to the grid. Only the button in there submits.
    await actor.type(typed(), 'nǐ{Enter}');
    expect(posts(calls)).toEqual([]);
    await actor.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    await actor.click(await screen.findByRole('button', { name: 'Tải lại câu hỏi' }));

    expect(await screen.findByRole('button', { name: 'Đang tải lại câu hỏi...' })).toBeDisabled();
    await submitInVain();
    answerReload(new Response(JSON.stringify({ detail: 'Mất kết nối.' }), { status: 400 }));

    expect(await screen.findByText('Không tải lại được câu hỏi: Mất kết nối.')).toBeInTheDocument();
    await submitInVain();
    expect(typed()).toHaveValue('nǐ');
    await actor.click(button('Trước'));
    expect(await option()).toBeChecked();
    await actor.click(button('Sau'));
    expect(posts(calls)).toHaveLength(1);

    await actor.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(loads).toBe(3));
    answerReload(quiz);
    await waitFor(() => expect(screen.queryByRole('button', { name: /Thử lại|Đang tải lại/ })).not.toBeInTheDocument());
    expect((await openGrid()).getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
    expect(typed()).toHaveValue('nǐ');
  });

  it('says so and can show the text when the device has no matching voice', async () => {
    const actor = userEvent.setup();
    await openQuiz();

    expect(await screen.findByText(/không có giọng đọc Tiếng Trung \(zh-CN\)/)).toBeInTheDocument();
    expect(screen.getAllByText('你好')).toHaveLength(1);
    await actor.click(screen.getByRole('button', { name: 'Hiện chữ' }));
    expect(screen.getAllByText('你好')).toHaveLength(2);
    // The button is gone; keyboard users must stay at the same place.
    expect(document.activeElement).toHaveTextContent('你好');
    expect(document.activeElement).not.toBe(document.body);
  });

  it('reads the audio text with the voice of the course language', async () => {
    const actor = userEvent.setup();
    const voice = { lang: 'zh_CN' } as SpeechSynthesisVoice;
    const speak = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [{ lang: 'zh-HK' }, voice],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      cancel: vi.fn(),
      speak,
    });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    await openQuiz();

    await actor.click(await screen.findByRole('button', { name: 'Nghe' }));

    expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: '你好', voice }));
  });

  it('only accepts a voice of the exact locale', () => {
    const voices = ['zh-HK', 'zh-TW', 'en-GB'].map((lang) => ({ lang }) as SpeechSynthesisVoice);
    expect(findVoice(voices, 'zh-CN')).toBeUndefined();
    expect(findVoice(voices, 'en-US')).toBeUndefined();
    expect(findVoice([...voices, { lang: 'zh_CN_#Hans' } as SpeechSynthesisVoice], 'zh-CN')?.lang).toBe('zh_CN_#Hans');
  });
});

describe('Quiz editor', () => {
  afterEach(() => vi.restoreAllMocks());

  const stored: ManageQuiz = {
    version: 3,
    passPercent: 80,
    questions: [
      { ...quiz.questions[0], answers: ['你好'], explanation: null, wordText: null },
      { ...quiz.questions[1], answers: ['nǐ'], explanation: 'Thanh 3', wordText: '你' },
    ],
  };

  it('reorders, deletes and adds questions, keeping the ids of old ones and the draft when saving fails', async () => {
    const actor = userEvent.setup();
    setStoredToken('jwt');
    const calls = fakeApi({
      'GET /api/auth/me': user('Author'),
      'GET /api/languages': [chinese],
      'GET /api/manage/courses': [course()],
      'GET /api/manage/courses/c-1': course(),
      [`GET /api/lessons/${lessonId()}`]: lesson(),
      [`GET /api/manage/lessons/${lessonId()}/quiz`]: stored,
      [`PUT /api/manage/lessons/${lessonId()}/quiz`]: (() => {
        const answers = [
          new Response(JSON.stringify({ errors: { 'questions[1].Answers': ['Cần đúng một đáp án.'] } }), { status: 400 }),
          new Response(JSON.stringify({ detail: 'Quiz vừa được sửa ở nơi khác.' }), { status: 409 }),
        ];
        return () => answers.shift() ?? stored;
      })(),
    });
    window.history.pushState({}, '', `/manage/courses/c-1?lesson=${lessonId()}&tab=quiz`);
    render(<App />);
    await actor.click(await screen.findByRole('link', { name: 'Sửa quiz' }));

    await screen.findByRole('button', { name: 'Lưu quiz' });
    openRow('Câu 2');
    await actor.click(button('Đưa câu 2 lên'));
    openRow('Câu 2');
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    await actor.click(button('Xóa câu 2'));
    await actor.click(button('Thêm câu hỏi'));
    await actor.type(screen.getByRole('textbox', { name: 'Câu hỏi' }), 'Chọn nghĩa');
    await actor.type(screen.getByRole('textbox', { name: 'Câu 2: lựa chọn 1' }), 'China');
    await actor.type(screen.getByRole('textbox', { name: 'Câu 2: lựa chọn 2' }), 'china');
    await actor.click(screen.getByRole('radio', { name: 'Câu 2: lựa chọn 1 là đáp án đúng' }));
    await actor.click(button('Lưu quiz'));

    expect(await screen.findByText('Câu 2: Cần đúng một đáp án.')).toBeInTheDocument();
    await actor.click(button('Lưu quiz'));
    expect(await screen.findByText('Quiz vừa được sửa ở nơi khác.')).toBeInTheDocument();
    expect(prompts()).toEqual(['Gõ pinyin của 你', 'Chọn nghĩa']);
    await actor.click(button('Lưu quiz'));
    expect(await screen.findByText('Đã lưu quiz.')).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(`/manage/courses/c-1?lesson=${lessonId()}&tab=quiz`);
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      version: 3,
      passPercent: 80,
      questions: [
        { id: 'q-2', type: 'TypedAnswer', prompt: 'Gõ pinyin của 你', audioText: null, options: [], answers: ['nǐ'], explanation: 'Thanh 3', wordText: '你' },
        { type: 'SingleChoice', prompt: 'Chọn nghĩa', audioText: null, options: ['China', 'china'], answers: ['China'], explanation: null, wordText: null },
      ],
    });
  });
});
