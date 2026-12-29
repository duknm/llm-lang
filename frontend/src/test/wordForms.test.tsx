// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mở cửa sổ từ vựng từ tab Từ vựng của bài
// 2026-12-26: thử đủ thứ tự trả lời của hai lần kiểm tra /me quanh một lần lưu
// 2026-12-26: tạo file, chọn dạng chữ trong hồ sơ và cách hiện ở thẻ ôn, bảng từ, trình soạn

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken, TOKEN_STORAGE_KEY } from '@/api/client';
import { shownForms } from '@/lib/wordForms';
import { fakeApi } from '@/test/fakeApi';
import type { Language, LessonWord, ReviewCard, User, WordForm } from '@/types/api';

const chinese: Language = {
  code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'FontSC', ttsLocale: 'zh-CN',
  textName: 'Giản thể', textAltName: 'Phồn thể', textAltLang: 'zh-Hant', textAltFontFamily: 'FontTC',
};
const english: Language = {
  code: 'en', name: 'Tiếng Anh', nativeName: 'English', direction: 'ltr', fontFamily: 'sans-serif', ttsLocale: 'en-US',
  textName: null, textAltName: null, textAltLang: null, textAltFontFamily: null,
};
/** What an API from before this feature sends. */
const olderChinese: Language = {
  code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'FontSC', ttsLocale: 'zh-CN',
};

const words: LessonWord[] = [
  { text: '爱', textAlt: '愛', reading: 'ài', meaningVi: 'yêu', example: '我爱你' },
  { text: '你', textAlt: null, reading: 'nǐ', meaningVi: 'bạn', example: null },
];
const reviewCard = (word: LessonWord, extra: object = { textAltLang: 'zh-Hant', textAltFontFamily: 'FontTC' }): ReviewCard => ({
  id: `card-${word.text}`, state: 'New', dueAt: new Date(Date.now() - 60_000).toISOString(), lastReviewAt: null, stability: 0,
  difficulty: 0, scheduledDays: 0, learningStep: 0, reps: 0, lapses: 0,
  word: { id: `w-${word.text}`, languageCode: 'zh', direction: 'ltr', fontFamily: 'FontSC', ttsLocale: 'zh-CN', meaningsEn: [], ...word, ...extra },
});

const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
const PUT_PATH = 'PUT /api/users/me/word-forms/zh';

const createUser = (wordForms?: Record<string, WordForm>, id: string = crypto.randomUUID()): User => ({
  id, email: `${id}@example.test`, displayName: 'Moi', role: 'Author', createdAt: '2026-01-01T00:00:00Z', wordForms,
});

const speech = { getVoices: vi.fn(), speak: vi.fn(), cancel: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
const spoken = () => speech.speak.mock.calls.map(([utterance]) => (utterance as SpeechSynthesisUtterance).text);

// App keeps one query cache for the whole file: an hour later, what the test before loaded is loaded again.
const realNow = Date.now;
let hours = 0;
let lessonId = '';

beforeEach(() => {
  const offset = ++hours * 3_600_000;
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
  lessonId = `l-${hours}`;
  Object.values(speech).forEach((fn) => fn.mockReset());
  speech.getVoices.mockReturnValue([{ lang: 'zh-CN', name: 'test' }]);
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp(path: string, user: User, routes: Record<string, unknown> = {}) {
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': user,
    'GET /api/languages': [english, chinese],
    'GET /api/users/me/profile': { user, enrolledCourses: [] },
    'GET /api/courses': [],
    'GET /api/word-lists': [{
      id: 'list-1', code: 'hsk', languageCode: 'zh', languageName: 'Tiếng Trung', name: 'HSK', description: '', wordCount: 2, startedCount: 2, dueCount: 1,
    }],
    'GET /api/review-cards/courses': [],
    'GET /api/review-cards/due': { total: 1, cards: [reviewCard(words[0])] },
    [`GET /api/lessons/${lessonId}`]: {
      id: lessonId, chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa', chapterTitle: 'Chương 1', title: 'Bài 1',
      contentMarkdown: 'Nội dung bài', orderIndex: 1, language: chinese, words, isCompleted: false, quiz: null,
    },
    ...routes,
  });
  window.history.pushState({}, '', path);
  render(<App />);
  return { calls, actor: userEvent.setup() };
}

/** Like following a link: the app, and what it has loaded, stays. */
const goTo = (path: string) =>
  act(() => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

const choice = (name: string) => screen.findByRole('radio', { name });
const puts = (calls: { method: string; body: unknown }[]) =>
  calls.filter((c) => c.method === 'PUT').map((c) => (c.body as { form: WordForm }).form);
/** An answer that the test gives when it wants to. */
function later() {
  const answers: ((answer: unknown) => void)[] = [];
  return { route: () => new Promise((resolve) => answers.push(resolve)), answers };
}
const heading = 'Dạng chữ';

describe('shownForms', () => {
  it.each<[WordForm | undefined, string[]]>([
    ['Both', ['爱', '愛']],
    [undefined, ['爱', '愛']],
    ['Text', ['爱']],
    ['TextAlt', ['愛']],
    ['Newer' as WordForm, ['爱', '愛']],
  ])('%s', (form, expected) => {
    expect(shownForms(words[0], form).map((f) => f.text)).toEqual(expected);
    expect(shownForms(words[1], form).map((f) => f.text)).toEqual(['你']);
    expect(shownForms({ text: '你', textAlt: '你' }, form)).toEqual([{ text: '你', isAlt: false }]);
  });
});

describe.each<[WordForm | undefined, string[], string]>([
  [undefined, ['爱', '愛'], '爱'],
  ['Both', ['爱', '愛'], '爱'],
  ['Text', ['爱'], '爱'],
  ['TextAlt', ['愛'], '愛'],
])('With the choice %s', (form, shown, main) => {
  const user = () => createUser(form ? { zh: form } : {});
  const expectForms = () => {
    for (const text of ['爱', '愛']) {
      if (!shown.includes(text)) expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    if (shown.includes('爱')) {
      expect(screen.getByText('爱')).toHaveAttribute('lang', 'zh');
      expect(screen.getByText('爱').style.fontFamily).toContain('FontSC');
    }
    if (shown.includes('愛')) {
      expect(screen.getByText('愛')).toHaveAttribute('lang', 'zh-Hant');
      expect(screen.getByText('愛').style.fontFamily).toContain('FontTC');
    }
  };

  it('a review card shows it, and the voice still reads the main form', async () => {
    const { actor } = openApp('/review', user());
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
    await actor.click(await screen.findByRole('button', { name: 'Lật thẻ' }));

    expectForms();
    expect(screen.getByText(main)).toHaveClass('text-6xl');
    expect(screen.getByText('我爱你')).toHaveAttribute('lang', 'zh');
    await actor.click(screen.getByRole('button', { name: `Nghe ${main}` }));
    expect(spoken()).toEqual(['爱']);
  });

  it('the words of a lesson show it, and a word with one form always shows that', async () => {
    const { actor } = openApp(`/lessons/${lessonId}`, user());
    await screen.findByText(main);

    expectForms();
    expect(screen.getByText(main)).toHaveClass('text-lg');
    expect(screen.getByText('你')).toHaveAttribute('lang', 'zh');
    await actor.click(screen.getByRole('button', { name: `Nghe ${main}` }));
    await actor.click(screen.getByRole('button', { name: 'Nghe 你' }));
    expect(spoken()).toEqual(['爱', '你']);
  });
});

describe('The choice in the profile', () => {
  it('is offered for Chinese only, starts at both, and says what it does not change', async () => {
    openApp('/profile', createUser({}));

    expect(await choice('Cả hai')).toBeChecked();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('group', { name: 'Tiếng Trung' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Tiếng Anh' })).not.toBeInTheDocument();
    expect(screen.getByText(/Từ chỉ có một dạng chữ thì vẫn hiện dạng đó/)).toBeInTheDocument();
    expect(screen.getByText(/Quiz, câu ví dụ và nội dung bài giữ nguyên/)).toBeInTheDocument();
  });

  it('applies to the review page at once, without asking who is logged in again', async () => {
    const user = createUser({});
    const { calls, actor } = openApp('/profile', user, { [PUT_PATH]: { ...user, wordForms: { zh: 'TextAlt' } } });

    await actor.click(await choice('Phồn thể'));
    expect(await screen.findByText('Đã lưu.')).toBeInTheDocument();
    expect(await choice('Phồn thể')).toBeChecked();
    expect(puts(calls)).toEqual(['TextAlt']);

    goTo('/review');
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
    expect(await screen.findByText('愛')).toBeInTheDocument();
    expect(screen.queryByText('爱')).not.toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/api/auth/me')).toHaveLength(1);
  });

  it('goes back to the saved one when the API refuses', async () => {
    const { calls, actor } = openApp('/profile', createUser({ zh: 'Text' }), { [PUT_PATH]: problem(400, 'Không lưu được đâu.') });

    await actor.click(await choice('Phồn thể'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không lưu được đâu.');
    expect(await choice('Giản thể')).toBeChecked();
    expect(calls.filter((c) => c.path === '/api/auth/me')).toHaveLength(1);
  });

  it.each<[string, () => unknown, WordForm, string]>([
    ['the answer was lost but the choice was saved', noNetwork, 'TextAlt', 'Phồn thể'],
    ['the answer was lost and nothing was saved', noNetwork, 'Text', 'Giản thể'],
    ['the API failed', problem(500, 'Đã có lỗi xảy ra.'), 'Text', 'Giản thể'],
  ])('shows what the server has when %s', async (_, answer, onServer, expected) => {
    const user = createUser({ zh: 'Text' });
    let me: unknown = user;
    const { actor } = openApp('/profile', user, {
      'GET /api/auth/me': () => me,
      [PUT_PATH]: () => {
        me = { ...user, wordForms: { zh: onServer } };
        return answer();
      },
    });

    await actor.click(await choice('Phồn thể'));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await choice(expected)).toBeChecked();
    expect(screen.queryByText('Đã lưu.')).not.toBeInTheDocument();
  });

  it('keeps the last known one, and the session, when the API does not answer at all', async () => {
    const user = createUser({ zh: 'Text' });
    let isOnline = true;
    const { actor } = openApp('/profile', user, { 'GET /api/auth/me': () => (isOnline ? user : noNetwork()), [PUT_PATH]: noNetwork });
    const target = await choice('Phồn thể');
    isOnline = false;

    await actor.click(target);

    expect(await screen.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');
    expect(await choice('Giản thể')).toBeChecked();
    expect(screen.getAllByTitle('Đăng xuất')[0]).toBeInTheDocument();
  });

  it('sends quick changes one after the other, and the last one stays', async () => {
    const user = createUser({});
    const save = later();
    const { calls, actor } = openApp('/profile', user, { [PUT_PATH]: save.route });

    await actor.click(await choice('Giản thể'));
    await actor.click(await choice('Phồn thể'));
    expect(await choice('Phồn thể')).toBeChecked();
    expect(await choice('Phồn thể')).toHaveFocus();
    expect(puts(calls)).toEqual(['Text']);

    await act(async () => save.answers[0]({ ...user, wordForms: { zh: 'Text' } }));
    await waitFor(() => expect(puts(calls)).toEqual(['Text', 'TextAlt']));
    expect(await choice('Phồn thể')).toBeChecked();

    await act(async () => save.answers[1]({ ...user, wordForms: { zh: 'TextAlt' } }));
    expect(await screen.findByText('Đã lưu.')).toBeInTheDocument();
    expect(await choice('Phồn thể')).toBeChecked();
  });

  it('of one user never reaches the next, even when the answer comes late', async () => {
    const [an, binh] = [createUser({}, 'u-an'), createUser({ zh: 'Text' }, 'u-binh')];
    let me = an;
    const save = later();
    const { calls, actor } = openApp('/profile', an, { 'GET /api/auth/me': () => me, [PUT_PATH]: save.route });
    await actor.click(await choice('Phồn thể'));
    await actor.click(await choice('Cả hai')); // Waits for the first one, and must never be sent as Bình.

    me = binh;
    setStoredToken('jwt-binh');
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
    await waitFor(async () => expect(await choice('Giản thể')).toBeChecked());
    await act(async () => save.answers[0]({ ...an, wordForms: { zh: 'TextAlt' } }));

    expect(await choice('Giản thể')).toBeChecked();
    expect(puts(calls)).toEqual(['TextAlt']);
  });

  it.each<[string, 'old' | 'new', (user: User) => unknown]>([
    ['answers first', 'old', (user) => user],
    ['fails first', 'old', noNetwork],
    ['answers last', 'new', (user) => user],
    ['fails last', 'new', noNetwork],
  ])('is not undone by a session check that was sent before it and %s', async (_, first, oldAnswer) => {
    const user = createUser({});
    const saved = { ...user, wordForms: { zh: 'TextAlt' } };
    const me = later();
    let isLate = false;
    const { calls, actor } = openApp('/profile', user, {
      'GET /api/auth/me': () => (isLate ? me.route() : user),
      [PUT_PATH]: saved,
    });
    const target = await choice('Phồn thể');
    isLate = true;
    setStoredToken('jwt-2'); // The same user logged in again in another tab.
    await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_STORAGE_KEY })));
    expect(me.answers).toHaveLength(1);

    await actor.click(target);
    await screen.findByText('Đã lưu.');
    expect(me.answers).toHaveLength(2);

    const answerOld = () => act(async () => me.answers[0](oldAnswer(user)));
    const answerNew = () => act(async () => me.answers[1](saved));
    for (const answer of first === 'old' ? [answerOld, answerNew] : [answerNew, answerOld]) {
      await answer();
      expect(await choice('Phồn thể')).toBeChecked();
      expect(screen.queryByText(/Chưa kết nối được để mở phiên đăng nhập/)).not.toBeInTheDocument();
    }
    expect(calls.filter((c) => c.path === '/api/auth/me')).toHaveLength(3);
  });

  it.each<[string, User, Language[]]>([
    ['has no choices', createUser(undefined), [english, chinese]],
    ['does not name the forms', createUser({}), [english, olderChinese]],
  ])('is hidden when an older API %s', async (_, user, languages) => {
    const { calls } = openApp('/profile', user, { 'GET /api/languages': languages });

    expect(await screen.findByText(/Bạn chưa đăng ký khóa học nào/)).toBeInTheDocument();
    if (user.wordForms) await waitFor(() => expect(calls.some((c) => c.path === '/api/languages')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('heading', { name: heading })).not.toBeInTheDocument());
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });
});

describe('An older API', () => {
  it('still shows both forms on a card, both as the language of the word', async () => {
    const { actor } = openApp('/review', createUser(undefined), {
      'GET /api/review-cards/due': { total: 1, cards: [reviewCard(words[0], {})] },
    });
    await actor.click(await screen.findByRole('button', { name: 'Ôn ngay' }));

    expect(await screen.findByText('爱')).toHaveAttribute('lang', 'zh');
    expect(screen.getByText('愛')).toHaveAttribute('lang', 'zh');
    expect(screen.getByText('愛').style.fontFamily).toContain('FontSC');
  });
});

describe('The word editor', () => {
  async function openEditor(language: Language) {
    const course = {
      id: 'c-1', ownerId: 'u-1', ownerName: 'Moi', slug: 'khoa', title: 'Khóa chữ', description: '', level: 'Beginner', languageCode: language.code,
      languageName: language.name, track: null, status: 'Published', orderIndex: 1, chapterCount: 1, lessonCount: 1, completedLessons: 0,
      progressPercent: 0, isEnrolled: false, sequentialLock: false,
      chapters: [{ id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1, lessons: [{ id: 'l-1', chapterId: 'ch-1', title: 'Bài 1', orderIndex: 1, isCompleted: false }] }],
    };
    // The author's own choice must not hide a column from them.
    const { actor } = openApp('/manage/courses/c-1?lesson=l-1&tab=words', createUser({ zh: 'Text' }), {
      'GET /api/languages': [language],
      'GET /api/manage/courses': [course],
      'GET /api/manage/courses/c-1': course,
      'GET /api/lessons/l-1': {
        id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa chữ', chapterTitle: 'Chương 1', title: 'Bài 1',
        contentMarkdown: '', orderIndex: 1, language, words: [], isCompleted: false, quiz: null,
      },
      'GET /api/manage/lessons/l-1/words': { version: 1, words: [{ id: 'w-1', ...words[0] }] },
    });
    await actor.click(await screen.findByRole('button', { name: 'Sửa từ vựng' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Từ vựng: Bài 1' }));
    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), { target: { value: '好\thǎo\ttốt\t\t號' } });
    const headers = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((cell) => cell.textContent);
    const [preview, editor] = dialog.getAllByRole('table');
    return { dialog, preview: headers(preview), editor: headers(editor) };
  }

  it('names both columns after the forms and always shows both', async () => {
    const { dialog, preview, editor } = await openEditor(chinese);

    expect(editor).toEqual(['Số thứ tự', 'Từ (Giản thể) *', 'Phiên âm', 'Nghĩa *', 'Ví dụ', 'Phồn thể', 'Thao tác']);
    expect(preview).toEqual(['Từ (Giản thể)', 'Phiên âm', 'Nghĩa', 'Ví dụ', 'Phồn thể']);
    expect(dialog.getByRole('textbox', { name: 'Dòng 1: Từ (Giản thể)' })).toHaveValue('爱');
    const alt = dialog.getByRole('textbox', { name: 'Dòng 1: Phồn thể' });
    expect(alt).toHaveValue('愛');
    expect(alt).toHaveAttribute('lang', 'zh-Hant');
    expect(dialog.getByText('號')).toHaveAttribute('lang', 'zh-Hant');
  });

  it.each([english, olderChinese])('keeps the general labels for $name without names', async (language) => {
    const { preview, editor } = await openEditor(language);

    expect(editor).toEqual(['Số thứ tự', 'Từ *', 'Phiên âm', 'Nghĩa *', 'Ví dụ', 'Dạng chữ thứ hai', 'Thao tác']);
    expect(preview).toEqual(['Từ', 'Phiên âm', 'Nghĩa', 'Ví dụ', 'Dạng thứ hai']);
  });
});
