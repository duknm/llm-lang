// LỊCH SỬ THAY ĐỔI
// 2026-12-24: xóa lại quiz đã xóa thì nhận 404 như API thật
// 2026-12-23: thêm ca timeout khi lưu từ, lưu quiz, xóa quiz
// 2026-12-23: trang Quản lý không còn tải danh sách người học
// 2026-12-23: thêm ca khóa khi đang lưu, nội dung chưa nhập, chọn cách đọc CSV, file lỗi, số câu tự giảm
// 2026-12-23: tạo file

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { LessonWordTable } from '@/components/LessonWordTable';
import { fakeApi } from '@/test/fakeApi';
import type { CourseDetail, LessonWord, ManageLessonWords, UpsertQuizInput } from '@/types/api';

const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto Sans SC', ttsLocale: 'zh-CN' };

const word = (text: string, reading: string | null, meaningVi: string, extra: Partial<LessonWord> = {}): LessonWord => ({
  text,
  textAlt: null,
  reading,
  meaningVi,
  example: null,
  ...extra,
});

const course: CourseDetail = {
  id: 'c-words',
  ownerId: 'u-1',
  ownerName: 'Miz',
  slug: 'words',
  title: 'Khóa từ vựng',
  description: '',
  level: 'Beginner',
  languageCode: 'zh',
  languageName: 'Tiếng Trung',
  track: null,
  status: 'Published',
  orderIndex: 1,
  chapterCount: 1,
  lessonCount: 1,
  completedLessons: 0,
  progressPercent: 0,
  isEnrolled: false,
  sequentialLock: false,
  chapters: [
    {
      id: 'ch-1',
      courseId: 'c-words',
      title: 'Chương 1',
      orderIndex: 1,
      lessons: [{ id: 'l-1', chapterId: 'ch-1', title: 'Bài 1', orderIndex: 1, isCompleted: false }],
    },
  ],
};

const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const conflict = problem(409, 'Danh sách từ vừa được sửa ở nơi khác.');

/** Opens the manage page and presses one of the buttons of the lesson. */
async function openEditor(button: string, dialog: string, routes: Record<string, unknown>) {
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': { id: 'u-1', email: 'user@example.test', displayName: 'Moi', role: 'Author', createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/languages': [chinese],
    'GET /api/manage/courses': [course],
    'GET /api/manage/courses/c-words': course,
    ...routes,
  });
  window.history.pushState({}, '', '/manage');
  render(<App />);
  const actor = userEvent.setup();
  await actor.click(await screen.findByRole('heading', { name: 'Khóa từ vựng' }));
  await actor.click(await screen.findByRole('button', { name: button }));
  return { actor, calls, dialog: within(await screen.findByRole('dialog', { name: dialog })) };
}

const putBodies = (calls: { method: string; body: unknown }[]) => calls.filter((c) => c.method === 'PUT').map((c) => c.body);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Every browser has this, but jsdom does not.
File.prototype.arrayBuffer ??= function (this: File) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(this);
  });
};

describe('Lesson words editor', () => {
  const saved: ManageLessonWords = { version: 4, words: [word('你好', 'nǐ hǎo', 'xin chào')] };
  const open = (routes: Record<string, unknown> = {}) =>
    openEditor('Từ vựng của bài Bài 1', 'Từ vựng: Bài 1', { 'GET /api/manage/lessons/l-1/words': saved, ...routes });

  it('imports a CSV file into the table, and keeps the draft when saving conflicts', async () => {
    const answers = [conflict(), { version: 5, words: [] }];
    const { actor, calls, dialog } = await open({ 'PUT /api/manage/lessons/l-1/words': () => answers.shift() });
    const file = new File(['\uFEFFtừ;phiên âm;nghĩa\r\n你好;nǐ hǎo;xin chào\r\n谢谢;xiè xie;cảm ơn\r\n再见;zài jiàn;\r\n'], 'words.csv');

    await actor.upload(await dialog.findByLabelText(/Chọn file CSV/), file);
    expect(await dialog.findByText('1 dòng hợp lệ · 1 dòng lỗi · 1 dòng trùng bị bỏ qua')).toBeInTheDocument();
    expect(dialog.getByText('Dòng 4: Thiếu nghĩa.')).toBeInTheDocument();
    expect(dialog.getByText('Dòng trùng: 2.')).toBeInTheDocument();
    await actor.click(dialog.getByRole('button', { name: 'Nhập 1 từ vào bảng' }));
    expect(putBodies(calls)).toEqual([]);

    await actor.click(dialog.getByRole('button', { name: 'Đưa dòng 2 lên' }));
    await actor.type(dialog.getByRole('textbox', { name: 'Dòng 1: Ví dụ' }), '谢谢你');
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(await dialog.findByText('Danh sách từ vừa được sửa ở nơi khác.')).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: 'Dòng 1: Từ' })).toHaveValue('谢谢');

    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(await screen.findByText('Đã lưu từ vựng.')).toBeInTheDocument();
    const body = { version: 4, words: [word('谢谢', 'xiè xie', 'cảm ơn', { example: '谢谢你' }), saved.words[0]] };
    expect(putBodies(calls)).toEqual([body, body]);
  });

  it('replaces the list with pasted cells, and asks before closing without saving', async () => {
    const { actor, dialog } = await open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), { target: { value: '好\thǎo\ttốt\n你好\tnǐ hǎo\txin chào' } });
    await actor.click(dialog.getByRole('radio', { name: 'Thay toàn bộ' }));
    await actor.click(dialog.getByRole('button', { name: 'Nhập 2 từ vào bảng' }));
    expect(dialog.getAllByRole('textbox', { name: /: Từ$/ }).map((box) => (box as HTMLInputElement).value)).toEqual(['好', '你好']);

    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    expect(confirm).toHaveBeenCalledWith('Đóng mà không lưu từ vựng?');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refuses files that are not UTF-8 or too large, and lists over the limit', async () => {
    const { actor, dialog } = await open();
    const input = await dialog.findByLabelText(/Chọn file CSV/);

    await actor.upload(input, new File([new Uint8Array([0xc4, 0xe3, 0xba, 0xc3])], 'gbk.csv'));
    expect(await dialog.findByText(/không phải UTF-8.*CSV UTF-8/)).toBeInTheDocument();
    await actor.upload(input, new File(['a'.repeat(1024 * 1024 + 1)], 'large.csv'));
    expect(await dialog.findByText('File quá lớn, tối đa 1 MB.')).toBeInTheDocument();

    const lines = Array.from({ length: 200 }, (_, i) => `w${i},,n${i}`).join('\n');
    fireEvent.change(dialog.getByLabelText(/Hoặc dán từ Excel/), { target: { value: lines } });
    expect(dialog.getByRole('button', { name: 'Nhập 200 từ vào bảng' })).toBeDisabled();
    expect(dialog.getByText(/nhập xong sẽ có 201 từ/)).toBeInTheDocument();
    await actor.click(dialog.getByRole('radio', { name: 'Thay toàn bộ' }));
    expect(dialog.getByRole('button', { name: 'Nhập 200 từ vào bảng' })).toBeEnabled();
  });
});

describe('Quick import of words', () => {
  const open = (routes: Record<string, unknown> = {}) =>
    openEditor('Từ vựng của bài Bài 1', 'Từ vựng: Bài 1', { 'GET /api/manage/lessons/l-1/words': { version: 0, words: [] }, ...routes });
  type Dialog = Awaited<ReturnType<typeof open>>['dialog'];
  const paste = async (dialog: Dialog, value: string) =>
    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), { target: { value } });
  const pasted = (dialog: Dialog) => dialog.getByLabelText(/Hoặc dán từ Excel/);
  const preview = (dialog: Dialog) =>
    within(dialog.getByRole('table', { name: /từ/i })).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent));

  it('does not save while pasted words are not in the table yet', async () => {
    const { actor, calls, dialog } = await open({ 'PUT /api/manage/lessons/l-1/words': { version: 1, words: [] } });
    const warning = /còn từ chưa đưa vào bảng/;

    await paste(dialog, '好\thǎo\ttốt');
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(dialog.getByText(warning)).toBeInTheDocument();
    expect(putBodies(calls)).toEqual([]);
    expect(pasted(dialog)).toHaveValue('好\thǎo\ttốt');

    await actor.click(dialog.getByRole('button', { name: 'Xóa nội dung' }));
    expect(pasted(dialog)).toHaveValue('');
    expect(dialog.queryByText(warning)).not.toBeInTheDocument();
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    await waitFor(() => expect(putBodies(calls)).toEqual([{ version: 0, words: [] }]));
  });

  it('does not save while a chosen file is still being read', async () => {
    const { actor, calls, dialog } = await open({ 'PUT /api/manage/lessons/l-1/words': { version: 1, words: [] } });
    const file = new File(['a,,b'], 'slow.csv');
    file.arrayBuffer = () => new Promise(() => {});

    await actor.upload(await dialog.findByLabelText(/Chọn file CSV/), file);
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(dialog.getByText(/còn từ chưa đưa vào bảng/)).toBeInTheDocument();
    expect(putBodies(calls)).toEqual([]);
  });

  it('shows how the text was read, lets the author change it, and detects again for new text', async () => {
    const { actor, dialog } = await open();
    const header = () => dialog.getByRole('checkbox', { name: 'Dòng đầu là tiêu đề' });
    const delimiter = () => dialog.getByRole('combobox', { name: 'Dấu phân cách' });

    await paste(dialog, 'hi; hey,haɪ,xin chào; chào bạn');
    expect(dialog.getByRole('option', { name: 'Tự nhận (Chấm phẩy)' })).toBeInTheDocument();
    await actor.selectOptions(delimiter(), 'Phẩy');
    expect(preview(dialog)).toEqual([['hi; hey', 'haɪ', 'xin chào; chào bạn', '', '']]);

    await paste(dialog, 'term;/tɜːm/;nghĩa\nbook;/bʊk/;sách');
    expect(delimiter()).toHaveValue('');
    expect(header()).toBeChecked();
    await actor.click(header());
    expect(preview(dialog)).toEqual([['term', '/tɜːm/', 'nghĩa', '', ''], ['book', '/bʊk/', 'sách', '', '']]);

    await paste(dialog, 'từ;nghĩa\nbook;sách');
    expect(header()).toBeChecked();
    expect(preview(dialog)).toEqual([['book', '', 'sách', '', '']]);
  });

  it.each([
    ['too large', new File(['a'.repeat(1024 * 1024 + 1)], 'large.csv'), 'File quá lớn, tối đa 1 MB.'],
    ['not UTF-8', new File([new Uint8Array([0xc4, 0xe3, 0xba, 0xc3])], 'gbk.csv'), /không phải UTF-8/],
    ['empty', new File([' \n'], 'empty.csv'), 'File này không có dữ liệu.'],
  ])('keeps the text that is there when a file is %s', async (_, file, message) => {
    const { actor, dialog } = await open();
    await paste(dialog, '好,,tốt');
    await actor.upload(dialog.getByLabelText(/Chọn file CSV/), file);
    expect(await dialog.findByText(message)).toBeInTheDocument();
    expect(pasted(dialog)).toHaveValue('好,,tốt');
  });

  it('uses the file chosen last, also when the first one is read later', async () => {
    const { actor, dialog } = await open();
    const slow = new File([], 'slow.csv');
    let finishSlow = (_: ArrayBuffer) => {};
    slow.arrayBuffer = () => new Promise((resolve) => (finishSlow = resolve));
    const input = await dialog.findByLabelText(/Chọn file CSV/);

    await actor.upload(input, slow);
    await actor.upload(input, new File(['new,,mới'], 'fast.csv'));
    await waitFor(() => expect(pasted(dialog)).toHaveValue('new,,mới'));
    await act(async () => finishSlow(new TextEncoder().encode('old,,cũ').buffer as ArrayBuffer));
    expect(pasted(dialog)).toHaveValue('new,,mới');
  });
});

describe('While something is being saved', () => {
  const question = {
    id: 'q-1', type: 'TypedAnswer', prompt: 'Gõ', audioText: null, options: [], answers: ['a'], explanation: null, wordText: null,
  };
  const routes = {
    'GET /api/manage/lessons/l-1/words': { version: 1, words: [word('你好', null, 'xin chào'), word('好', null, 'tốt')] },
    'GET /api/manage/lessons/l-1/quiz': { version: 1, passPercent: 80, questions: [question] },
  };

  it.each([
    ['words', 'Từ vựng của bài Bài 1', 'Từ vựng: Bài 1', 'Lưu từ vựng', 'PUT /api/manage/lessons/l-1/words', 'Dòng 1: Nghĩa'],
    ['quiz', 'Quiz của bài Bài 1', 'Quiz: Bài 1', 'Lưu quiz', 'PUT /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
    ['deleted quiz', 'Quiz của bài Bài 1', 'Quiz: Bài 1', 'Xóa quiz', 'DELETE /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
  ])('locks the dialog of the %s, and unlocks it with the draft after an error', async (_, open, title, action, route, field) => {
    let answer = (_: Response) => {};
    const { actor, dialog } = await openEditor(open, title, { ...routes, [route]: () => new Promise((resolve) => (answer = resolve)) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const box = await dialog.findByRole('textbox', { name: field });
    await actor.type(box, ' 1');
    const draft = (box as HTMLInputElement).value;
    if (title.startsWith('Quiz')) await actor.click(dialog.getByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' }));
    if (title.startsWith('Quiz')) await dialog.findByRole('button', { name: 'Tạo câu hỏi' });

    await actor.click(dialog.getByRole('button', { name: action }));
    expect(await dialog.findByText('Đang lưu, vui lòng đợi')).toBeInTheDocument();
    confirm.mockClear();
    const controls = screen.getByRole('dialog').querySelectorAll('input, select, textarea, button');
    expect(controls.length).toBeGreaterThan(10);
    controls.forEach((control) => expect(control).toBeDisabled());
    await actor.type(box, ' 2');
    await actor.keyboard('{Escape}');
    fireEvent.keyDown(document, { key: 'Escape' });
    await actor.click(screen.getByRole('dialog').parentElement!);
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();

    answer(conflict());
    expect(await dialog.findByText('Danh sách từ vừa được sửa ở nơi khác.')).toBeInTheDocument();
    expect(dialog.queryByText('Đang lưu, vui lòng đợi')).not.toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: field })).toBeEnabled();
    expect(dialog.getByRole('textbox', { name: field })).toHaveValue(draft);
    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['words', 'Từ vựng của bài Bài 1', 'Từ vựng: Bài 1', 'Lưu từ vựng', 'PUT /api/manage/lessons/l-1/words', 'Dòng 1: Nghĩa'],
    ['quiz', 'Quiz của bài Bài 1', 'Quiz: Bài 1', 'Lưu quiz', 'PUT /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
    ['deleted quiz', 'Quiz của bài Bài 1', 'Quiz: Bài 1', 'Xóa quiz', 'DELETE /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
  ])('unlocks the dialog of the %s with the draft after a timeout, and sends the old version again', async (_, open, title, action, route, field) => {
    let answer: () => unknown = () => new Promise(() => {});
    const { actor, calls, dialog } = await openEditor(open, title, { ...routes, [route]: () => answer() });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const box = await dialog.findByRole('textbox', { name: field });
    await actor.type(box, ' 1');
    const draft = (box as HTMLInputElement).value;
    const sent = () => calls.filter((c) => `${c.method} ${c.path}` === route);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    fireEvent.click(dialog.getByRole('button', { name: action }));
    expect(await dialog.findByText('Đang lưu, vui lòng đợi')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(121_000));

    expect(await dialog.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');
    expect(dialog.queryByText('Đang lưu, vui lòng đợi')).not.toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: field })).toBeEnabled();
    expect(dialog.getByRole('textbox', { name: field })).toHaveValue(draft);
    expect(sent()).toHaveLength(1);

    // The first request was carried out after all: a save now meets a newer version, a delete finds nothing.
    const [secondAnswer, message] = route.startsWith('DELETE')
      ? [problem(404, 'Bài học này chưa có quiz.'), 'Bài học này chưa có quiz.']
      : [conflict, 'Danh sách từ vừa được sửa ở nơi khác.'];
    answer = secondAnswer;
    fireEvent.click(dialog.getByRole('button', { name: action }));
    expect(await dialog.findByText(message)).toBeInTheDocument();
    expect(sent()).toHaveLength(2);
    expect(sent()[1].body).toEqual(sent()[0].body);
    if (route.startsWith('PUT')) expect(sent()[1].body).toMatchObject({ version: 1 });
    expect(dialog.getByRole('textbox', { name: field })).toHaveValue(draft);
  });

  it('reports an error at once when there is no network', async () => {
    const { actor, dialog } = await openEditor('Từ vựng của bài Bài 1', 'Từ vựng: Bài 1', {
      ...routes,
      'PUT /api/manage/lessons/l-1/words': () => Promise.reject(new TypeError('Failed to fetch')),
    });
    const save = await dialog.findByRole('button', { name: 'Lưu từ vựng' });
    onlineManager.setOnline(false);
    try {
      await actor.click(save);
      expect(await dialog.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');
      expect(dialog.getByRole('button', { name: 'Đóng hộp thoại' })).toBeEnabled();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe('Quiz made from words', () => {
  const words = [word('你好', null, 'xin chào'), word('谢谢', null, 'cảm ơn'), word('再见', null, 'tạm biệt')];

  it('adds questions to the draft and saves them with the word they test', async () => {
    const { actor, calls, dialog } = await openEditor('Quiz của bài Bài 1', 'Quiz: Bài 1', {
      'GET /api/manage/lessons/l-1/words': { version: 1, words },
      'PUT /api/manage/lessons/l-1/quiz': { version: 1, passPercent: 80, questions: [] },
    });

    await actor.click(await dialog.findByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' }));
    expect(await dialog.findByRole('checkbox', { name: /gõ phiên âm/ })).not.toBeChecked();
    expect(dialog.getByText(/không loại được từ đồng âm, hãy xem lại các câu nghe trước khi lưu/)).toBeInTheDocument();
    for (const name of [/Cho từ, chọn nghĩa/, /Cho nghĩa, chọn từ/, /Cho nghĩa, gõ từ/]) await actor.click(dialog.getByRole('checkbox', { name }));
    await actor.click(dialog.getByRole('button', { name: 'Tạo câu hỏi' }));
    expect(dialog.getByText(/Đã thêm 3\/3 câu vào cuối quiz/)).toBeInTheDocument();
    // The blank question of a new quiz is gone.
    expect(dialog.getAllByRole('textbox', { name: 'Câu hỏi' })).toHaveLength(3);
    await actor.clear(dialog.getAllByRole('textbox', { name: /Từ được kiểm tra/ })[0]);

    await actor.click(dialog.getByRole('button', { name: 'Lưu quiz' }));
    await waitFor(() => expect(putBodies(calls)).toHaveLength(1));
    const { questions } = putBodies(calls)[0] as UpsertQuizInput;
    expect(questions.every((q) => q.type === 'SingleChoice' && q.options.length === 3 && q.answers[0] === q.audioText)).toBe(true);
    expect(questions.map((q) => q.audioText).sort()).toEqual(['你好', '再见', '谢谢'].sort());
    expect(questions.map((q) => q.wordText)).toEqual([null, questions[1].audioText, questions[2].audioText]);
  });

  it('lowers the number of questions to the room that is left', async () => {
    const list = Array.from({ length: 60 }, (_, i) => word(`字${i}`, null, `nghĩa ${i}`));
    const { actor, dialog } = await openEditor('Quiz của bài Bài 1', 'Quiz: Bài 1', { 'GET /api/manage/lessons/l-1/words': { version: 1, words: list } });
    await actor.click(await dialog.findByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' }));

    const count = await dialog.findByRole('spinbutton', { name: 'Số câu' });
    expect(count).toHaveValue(60);
    await actor.click(dialog.getByRole('button', { name: 'Tạo câu hỏi' }));
    expect(count).toHaveValue(40);
    await actor.click(dialog.getByRole('button', { name: 'Tạo câu hỏi' }));
    expect(dialog.getByText(/Đã thêm 40\/40 câu/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Tạo câu hỏi' })).toBeDisabled();
  }, 20_000);

  it('says so when the lesson has no saved words', async () => {
    const { actor, dialog } = await openEditor('Quiz của bài Bài 1', 'Quiz: Bài 1', {
      'GET /api/manage/lessons/l-1/words': { version: 0, words: [] },
    });
    await actor.click(await dialog.findByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' }));
    expect(await dialog.findByText(/chưa có từ nào được lưu/)).toBeInTheDocument();
  });
});

describe('Word table of a lesson', () => {
  const speech = { getVoices: vi.fn(), speak: vi.fn(), cancel: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const words = [word('学习', 'xué xí', 'học', { textAlt: '學習', example: '我学习' })];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('speechSynthesis', speech);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  });

  it('shows every text and reads the word aloud', async () => {
    speech.getVoices.mockReturnValue([{ lang: 'zh-CN', name: 'test' }]);
    render(<LessonWordTable words={words} language={chinese} />);

    for (const text of ['學習', 'xué xí', 'học', '我学习']) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText('学习')).toHaveAttribute('lang', 'zh');
    await userEvent.click(screen.getByRole('button', { name: 'Nghe 学习' }));
    expect(speech.speak.mock.calls[0][0].text).toBe('学习');
  });

  it('hides the buttons and says why when the device has no voice', () => {
    speech.getVoices.mockReturnValue([{ lang: 'en-US', name: 'test' }]);
    render(<LessonWordTable words={words} language={chinese} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('không có giọng đọc Tiếng Trung');
  });
});
