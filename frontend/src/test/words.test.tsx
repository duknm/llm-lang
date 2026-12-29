// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mở cửa sổ từ vựng và quiz từ các tab của bài
// 2026-12-29: không đổi được trang tính khi đang đọc file khác
// 2026-12-29: nhập từ Excel
// 2026-12-24: từ không có phiên âm đổi nghĩa qua CSV thì hỏi trước; id trùng hoặc null
// 2026-12-24: thêm test giữ id của từ khi lưu, dùng chung bộ ca ghép từ với backend; hỏi trước khi xóa từ có thẻ ôn
// 2026-12-24: xóa lại quiz đã xóa thì nhận 404 như API thật
// 2026-12-23: thêm ca timeout khi lưu từ, lưu quiz, xóa quiz
// 2026-12-23: trang Quản lý không còn tải danh sách người học
// 2026-12-23: thêm ca khóa khi đang lưu, nội dung chưa nhập, chọn cách đọc CSV, file lỗi, số câu tự giảm
// 2026-12-23: tạo file

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { LessonWordTable } from '@/components/LessonWordTable';
import { matchSavedWords } from '@/lib/lessonWords';
import { fakeApi } from '@/test/fakeApi';
import { raw, xlsx } from '@/test/xlsx';
import type { CourseDetail, LessonWord, ManageLessonWord, ManageLessonWords, UpsertQuizInput } from '@/types/api';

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

const lessonDetail = {
  id: 'l-1', chapterId: 'ch-1', courseId: 'c-words', courseSlug: 'words', courseTitle: 'Khóa từ vựng', chapterTitle: 'Chương 1',
  title: 'Bài 1', contentMarkdown: 'Nội dung bài', orderIndex: 1, language: chinese, words: [], isCompleted: false,
  quiz: { questionCount: 1, passPercent: 80, bestScorePercent: null },
};

/** Opens a lesson in the management area and edits one of its parts. */
async function openEditor(part: 'words' | 'quiz', routes: Record<string, unknown>) {
  setStoredToken('jwt');
  const calls = fakeApi({
    'GET /api/auth/me': { id: 'u-1', email: 'user@example.test', displayName: 'Moi', role: 'Author', createdAt: '2026-01-01T00:00:00Z' },
    'GET /api/languages': [chinese],
    'GET /api/manage/courses': [course],
    'GET /api/manage/courses/c-words': course,
    'GET /api/lessons/l-1': lessonDetail,
    ...routes,
  });
  window.history.pushState({}, '', `/manage/courses/c-words?lesson=l-1&tab=${part}`);
  render(<App />);
  const actor = userEvent.setup();
  await actor.click(await screen.findByRole('button', { name: part === 'words' ? 'Sửa từ vựng' : 'Sửa quiz' }));
  return { actor, calls, dialog: within(await screen.findByRole('dialog', { name: part === 'words' ? 'Từ vựng: Bài 1' : 'Quiz: Bài 1' })) };
}

const putBodies = (calls: { method: string; body: unknown }[]) => calls.filter((c) => c.method === 'PUT').map((c) => c.body);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Lesson words editor', () => {
  const saved: ManageLessonWords = { version: 4, words: [word('你好', 'nǐ hǎo', 'xin chào')] };
  const open = (routes: Record<string, unknown> = {}) =>
    openEditor('words', { 'GET /api/manage/lessons/l-1/words': saved, ...routes });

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

describe('Ids of saved words', () => {
  type Content = [text: string, reading: string | null, meaning: string];
  type MatchCase = {
    name: string;
    saved: Content[];
    rows: { id?: number; text: string; reading: string | null; meaning: string }[];
    expected: (number | null)[];
  };
  // Read at run time, not imported: the web build must not need the backend folder.
  const cases: MatchCase[] = JSON.parse(
    readFileSync('../backend/tests/Application.Tests/Lessons/word-match-cases.json', 'utf8')
  );

  it.each(cases)('matches like the backend: $name', ({ saved, rows, expected }) => {
    const savedWords = saved.map(([text, reading, meaning], i) => ({ ...word(text, reading, meaning), id: `w-${i}` }));
    const { words, removed } = matchSavedWords(
      savedWords,
      rows.map(({ id, text, reading, meaning }) => ({ ...word(text, reading, meaning), id: id === undefined ? undefined : `w-${id}` }))
    );

    expect(words.map((w) => w.id)).toEqual(expected.map((index) => (index === null ? undefined : `w-${index}`)));
    expect(removed).toEqual(savedWords.filter((_, i) => !expected.includes(i)));
  });

  it('gives a saved word to one row only, and treats a null id as none', () => {
    const stored = [{ id: 'w-1', ...word('学', 'xué', 'học') }];
    const row = (id: string | null) => ({ ...stored[0], id }) as ManageLessonWord;

    expect(matchSavedWords(stored, [row(null)])).toEqual({ words: stored, removed: [] });
    expect(matchSavedWords([], [row(null)]).words[0].id).toBeUndefined();
    // The id alone decides for a row that has one: it does not fall back to the content.
    const twice = matchSavedWords([...stored, { ...stored[0], id: 'w-2' }], [row('w-1'), row('w-1')]);
    expect(twice.removed.map((w) => w.id)).toEqual(['w-2']);
  });

  const saved: ManageLessonWord[] = [
    { id: 'w-1', ...word('你好', 'nǐ hǎo', 'xin chào') },
    { id: 'w-2', ...word('谢谢', 'xièxie', 'cảm ơn') },
    { id: 'w-3', ...word('再见', 'zàijiàn', 'tạm biệt') },
  ];
  const open = (words = saved) =>
    openEditor('words', {
      'GET /api/manage/lessons/l-1/words': { version: 4, words },
      'PUT /api/manage/lessons/l-1/words': { version: 5, words: [] },
    });
  const sentIds = (calls: { method: string; body: unknown }[]) =>
    (putBodies(calls)[0] as ManageLessonWords).words.map((w) => [w.id, w.text]);
  const retype = async (dialog: Awaited<ReturnType<typeof open>>['dialog'], name: string, value: string) =>
    fireEvent.change(await dialog.findByRole('textbox', { name }), { target: { value } });

  it('sends the ids back after edits and a new order, without asking', async () => {
    const { actor, calls, dialog } = await open();
    const confirm = vi.spyOn(window, 'confirm');

    await retype(dialog, 'Dòng 1: Từ', '您好');
    await retype(dialog, 'Dòng 2: Nghĩa', 'cám ơn');
    await actor.click(dialog.getByRole('button', { name: 'Đưa dòng 3 lên' }));
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));

    await waitFor(() => expect(sentIds(calls)).toEqual([['w-1', '您好'], ['w-3', '再见'], ['w-2', '谢谢']]));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('finds the ids again when a CSV replaces the whole list', async () => {
    const { actor, calls, dialog } = await open();
    const confirm = vi.spyOn(window, 'confirm');

    // Another order, another reading, another meaning and a new word.
    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), {
      target: { value: '再见\tzài jiàn\ttạm biệt\n你好\tnǐ hǎo\tchào\n人\trén\tngười\n谢谢\txièxie\tcảm ơn' },
    });
    await actor.click(dialog.getByRole('radio', { name: 'Thay toàn bộ' }));
    await actor.click(dialog.getByRole('button', { name: 'Nhập 4 từ vào bảng' }));
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));

    await waitFor(() =>
      expect(sentIds(calls)).toEqual([['w-3', '再见'], ['w-1', '你好'], [undefined, '人'], ['w-2', '谢谢']])
    );
    expect(confirm).not.toHaveBeenCalled();
  });

  it('warns that review cards will be lost, and keeps the draft when the author stops', async () => {
    const { actor, calls, dialog } = await open();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    await actor.click(await dialog.findByRole('button', { name: 'Xóa dòng 2' }));
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0]).toMatch(/xóa 1 từ khỏi bài: 谢谢\.[\s\S]*Thẻ ôn của người học cho các từ này sẽ mất/);
    expect(putBodies(calls)).toEqual([]);
    expect(dialog.getAllByRole('textbox', { name: /: Từ$/ })).toHaveLength(2);

    confirm.mockReturnValue(true);
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    await waitFor(() => expect(sentIds(calls)).toEqual([['w-1', '你好'], ['w-3', '再见']]));
  });

  it('asks when a CSV gives a word without a reading another meaning, but not for the same edit in the table', async () => {
    const { actor, calls, dialog } = await open([{ id: 'w-1', ...word('bank', null, 'ngân hàng') }]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), { target: { value: 'bank\t\tbăng ghế' } });
    await actor.click(dialog.getByRole('radio', { name: 'Thay toàn bộ' }));
    await actor.click(dialog.getByRole('button', { name: 'Nhập 1 từ vào bảng' }));
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(confirm.mock.calls[0][0]).toContain('xóa 1 từ khỏi bài: bank.');
    expect(putBodies(calls)).toEqual([]);

    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    confirm.mockReturnValue(true);
    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    await actor.click(await screen.findByRole('button', { name: 'Sửa từ vựng' }));
    const again = within(await screen.findByRole('dialog', { name: 'Từ vựng: Bài 1' }));
    confirm.mockClear();
    fireEvent.change(await again.findByRole('textbox', { name: 'Dòng 1: Nghĩa' }), { target: { value: 'băng ghế' } });
    await actor.click(again.getByRole('button', { name: 'Lưu từ vựng' }));
    await waitFor(() => expect(sentIds(calls)).toEqual([['w-1', 'bank']]));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('names only the first words when many are removed', async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `w-${i}`, ...word(`字${i}`, null, `nghĩa ${i}`) }));
    const { actor, dialog } = await open(many);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.change(await dialog.findByLabelText(/Hoặc dán từ Excel/), { target: { value: '人\trén\tngười' } });
    await actor.click(dialog.getByRole('radio', { name: 'Thay toàn bộ' }));
    await actor.click(dialog.getByRole('button', { name: 'Nhập 1 từ vào bảng' }));
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));

    expect(confirm.mock.calls[0][0]).toContain('xóa 7 từ khỏi bài: 字0, 字1, 字2, 字3, 字4 và 2 từ khác.');
  });

  it('works with an older API that sends no ids', async () => {
    const { actor, calls, dialog } = await open(saved.map(({ id: _id, ...content }) => content));
    const confirm = vi.spyOn(window, 'confirm');

    await retype(dialog, 'Dòng 1: Nghĩa', 'chào');
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));

    await waitFor(() => expect(sentIds(calls)).toEqual([[undefined, '你好'], [undefined, '谢谢'], [undefined, '再见']]));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('Quick import of words', () => {
  const open = (routes: Record<string, unknown> = {}) =>
    openEditor('words', { 'GET /api/manage/lessons/l-1/words': { version: 0, words: [] }, ...routes });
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

describe('Words from an Excel file', () => {
  const saved: ManageLessonWords = { version: 0, words: [] };
  const open = (routes: Record<string, unknown> = {}) =>
    openEditor('words', { 'GET /api/manage/lessons/l-1/words': saved, ...routes });
  type Dialog = Awaited<ReturnType<typeof open>>['dialog'];
  const input = (dialog: Dialog) => dialog.findByLabelText(/hoặc Excel/);
  const pasteBox = (dialog: Dialog) => dialog.queryByLabelText(/Hoặc dán từ Excel/);
  const firstCells = (dialog: Dialog) =>
    within(dialog.getByRole('table', { name: /từ/i })).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);
  const book = (...rows: Parameters<typeof xlsx>[0][number]['rows']) =>
    new File([xlsx([{ name: 'Sheet1', rows }])], 'tu.xlsx');

  it('reads the sample, one sheet at a time', async () => {
    const { actor, calls, dialog } = await open({ 'PUT /api/manage/lessons/l-1/words': { version: 1, words: [] } });
    expect(await dialog.findByRole('link', { name: 'Tải file Excel mẫu' })).toHaveAttribute('href', '/tu-vung-mau.xlsx');
    await actor.upload(await input(dialog), new File([readFileSync('public/tu-vung-mau.xlsx')], 'tu-vung-mau.xlsx'));

    expect(await dialog.findByText('File: tu-vung-mau.xlsx')).toBeInTheDocument();
    expect(dialog.getByText('4 dòng hợp lệ · 0 dòng lỗi · 0 dòng trùng bị bỏ qua')).toBeInTheDocument();
    expect(pasteBox(dialog)).not.toBeInTheDocument();
    expect(dialog.queryByRole('combobox', { name: 'Dấu phân cách' })).not.toBeInTheDocument();
    const sheet = dialog.getByRole('combobox', { name: 'Trang tính' });
    expect(sheet).toHaveValue('Tiếng Trung');
    await actor.selectOptions(sheet, 'Tiếng Anh');
    expect(firstCells(dialog)).toEqual(['garden', 'share', 'neighbour']);

    await actor.click(dialog.getByRole('button', { name: 'Nhập 3 từ vào bảng' }));
    expect(pasteBox(dialog)).toHaveValue('');
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    await waitFor(() => expect(putBodies(calls)).toHaveLength(1));
    expect((putBodies(calls)[0] as ManageLessonWords).words[0]).toMatchObject({
      text: 'garden', reading: '/ˈɡɑːdn/', meaningVi: 'khu vườn', example: 'She has a small garden.', textAlt: null,
    });
  });

  it('names the rows as Excel does, and refuses cells that Excel changed, but only in columns that are read', async () => {
    const { actor, dialog } = await open();
    const date = raw('n', '<v>45000</v>', 1);
    await actor.upload(
      await input(dialog),
      book(['từ', 'nghĩa', 'ngày học'], ['một', '1', date], null, ['hai'], [date, 'ba'], ['bốn', raw('e', '<v>#N/A</v>')], ['năm', raw('n', '<v>0.5</v>', 2)])
    );
    expect(await dialog.findByText('1 dòng hợp lệ · 4 dòng lỗi · 0 dòng trùng bị bỏ qua')).toBeInTheDocument();
    expect(dialog.getByText('Dòng 4: Thiếu nghĩa.')).toBeInTheDocument();
    expect(dialog.getByText('Dòng 5: Excel đã đổi ô này thành ngày giờ, không còn chữ gốc.')).toBeInTheDocument();
    expect(dialog.getByText('Dòng 6: Ô bị lỗi #N/A trong Excel.')).toBeInTheDocument();
    expect(dialog.getByText(/^Dòng 7: Ô số có định dạng riêng/)).toBeInTheDocument();
    expect(firstCells(dialog)).toEqual(['một']);
  });

  it('lets the author say that the first row is no header, and skips empty sheets', async () => {
    const { actor, dialog } = await open();
    const file = xlsx([{ name: 'Trống', rows: [] }, { name: 'Từ', rows: [['term', '/tɜːm/', 'nghĩa'], ['book', '/bʊk/', 'sách']] }]);
    await actor.upload(await input(dialog), new File([file], 'tu.xlsx'));
    const header = await dialog.findByRole('checkbox', { name: 'Dòng đầu là tiêu đề' });
    expect(dialog.queryByRole('combobox', { name: 'Trang tính' })).not.toBeInTheDocument();
    expect(header).toBeChecked();
    await actor.click(header);
    expect(firstCells(dialog)).toEqual(['term', 'book']);
  });

  it('is not saved over, and can be dropped', async () => {
    const { actor, calls, dialog } = await open({ 'PUT /api/manage/lessons/l-1/words': { version: 1, words: [] } });
    await actor.upload(await input(dialog), book(['một', '', '1']));
    await dialog.findByText('File: tu.xlsx');
    await actor.click(dialog.getByRole('button', { name: 'Lưu từ vựng' }));
    expect(dialog.getByText(/còn từ chưa đưa vào bảng/)).toBeInTheDocument();
    expect(putBodies(calls)).toEqual([]);
    await actor.click(dialog.getByRole('button', { name: 'Xóa nội dung' }));
    expect(pasteBox(dialog)).toHaveValue('');
    expect(dialog.queryByText('File: tu.xlsx')).not.toBeInTheDocument();
  });

  it.each([
    ['old or with a password', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), /có đặt mật khẩu/],
    ['damaged', new Uint8Array([0x50, 0x4b, 3, 4, 1]), /bị hỏng/],
    ['without data', xlsx([{ name: 'Trống', rows: [] }, { name: 'Ẩn', rows: [['a']], isHidden: true }]), 'File này không có dữ liệu. Trang tính đang ẩn không được đọc: Ẩn.'],
    ['a Word file', new Uint8Array(readFileSync('public/de-mau.docx')), 'Đây không phải file Excel (.xlsx).'],
    ['too large', new Uint8Array(5 * 1024 * 1024 + 1), /Excel tối đa 5 MB/],
  ])('says why a file is refused, and keeps the pasted text: %s', async (_, bytes, message) => {
    const { actor, dialog } = await open();
    fireEvent.change((await dialog.findByLabelText(/Hoặc dán từ Excel/)), { target: { value: '好,,tốt' } });
    await actor.upload(await input(dialog), new File([bytes], 'tu.xlsx'));
    expect(await dialog.findByText(message)).toBeInTheDocument();
    expect(pasteBox(dialog)).toHaveValue('好,,tốt');
  });

  it('keeps the sheet as it is while another file is being read', async () => {
    const { actor, dialog } = await open();
    await actor.upload(await input(dialog), new File([readFileSync('public/tu-vung-mau.xlsx')], 'a.xlsx'));
    const sheet = await dialog.findByRole('combobox', { name: 'Trang tính' });
    expect(sheet).toBeEnabled();
    const slow = new File([], 'slow.xlsx');
    slow.arrayBuffer = () => new Promise(() => {});
    await actor.upload(await input(dialog), slow);
    expect(sheet).toBeDisabled();
  });

  it('uses the file chosen last, and keeps the text when the reader cannot be downloaded', async () => {
    const { actor, dialog } = await open();
    const slow = new File([], 'slow.xlsx');
    let finishSlow = (_: ArrayBuffer) => {};
    slow.arrayBuffer = () => new Promise((resolve) => (finishSlow = resolve));
    await actor.upload(await input(dialog), slow);
    await actor.upload(await input(dialog), new File(['new,,mới'], 'fast.csv'));
    await waitFor(() => expect(pasteBox(dialog)).toHaveValue('new,,mới'));
    const old = xlsx([{ name: 'S', rows: [['cũ', '', 'old']] }]);
    await act(async () => finishSlow(old.slice().buffer as ArrayBuffer));
    expect(pasteBox(dialog)).toHaveValue('new,,mới');

    vi.doMock('@/lib/wordSheet', () => {
      throw new Error('Failed to fetch dynamically imported module');
    });
    await actor.upload(await input(dialog), new File([old], 'tu.xlsx'));
    expect(await dialog.findByText(/Không tải được phần đọc file Excel/)).toBeInTheDocument();
    expect(pasteBox(dialog)).toHaveValue('new,,mới');
    vi.doUnmock('@/lib/wordSheet');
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
    ['words', 'words' as const, 'Lưu từ vựng', 'PUT /api/manage/lessons/l-1/words', 'Dòng 1: Nghĩa'],
    ['quiz', 'quiz' as const, 'Lưu quiz', 'PUT /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
    ['deleted quiz', 'quiz' as const, 'Xóa quiz', 'DELETE /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
  ])('locks the dialog of the %s, and unlocks it with the draft after an error', async (_, part, action, route, field) => {
    let answer = (_: Response) => {};
    const { actor, dialog } = await openEditor(part, { ...routes, [route]: () => new Promise((resolve) => (answer = resolve)) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const box = await dialog.findByRole('textbox', { name: field });
    await actor.type(box, ' 1');
    const draft = (box as HTMLInputElement).value;
    if (part === 'quiz') await actor.click(dialog.getByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' }));
    if (part === 'quiz') await dialog.findByRole('button', { name: 'Tạo câu hỏi' });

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
    expect(screen.getByRole('dialog', { name: part === 'words' ? 'Từ vựng: Bài 1' : 'Quiz: Bài 1' })).toBeInTheDocument();

    answer(conflict());
    expect(await dialog.findByText('Danh sách từ vừa được sửa ở nơi khác.')).toBeInTheDocument();
    expect(dialog.queryByText('Đang lưu, vui lòng đợi')).not.toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: field })).toBeEnabled();
    expect(dialog.getByRole('textbox', { name: field })).toHaveValue(draft);
    await actor.click(dialog.getByRole('button', { name: 'Đóng hộp thoại' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['words', 'words' as const, 'Lưu từ vựng', 'PUT /api/manage/lessons/l-1/words', 'Dòng 1: Nghĩa'],
    ['quiz', 'quiz' as const, 'Lưu quiz', 'PUT /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
    ['deleted quiz', 'quiz' as const, 'Xóa quiz', 'DELETE /api/manage/lessons/l-1/quiz', 'Câu hỏi'],
  ])('unlocks the dialog of the %s with the draft after a timeout, and sends the old version again', async (_, part, action, route, field) => {
    let answer: () => unknown = () => new Promise(() => {});
    const { actor, calls, dialog } = await openEditor(part, { ...routes, [route]: () => answer() });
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
    const { actor, dialog } = await openEditor('words', {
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
    const { actor, calls, dialog } = await openEditor('quiz', {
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
    const { actor, dialog } = await openEditor('quiz', { 'GET /api/manage/lessons/l-1/words': { version: 1, words: list } });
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
    const { actor, dialog } = await openEditor('quiz', {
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
