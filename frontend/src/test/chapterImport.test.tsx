// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nhận loại câu NumberAnswer
// 2026-12-29: mở từ tab Nội dung của khóa, đổi khóa bằng ô ở đầu trang
// 2026-12-28: thêm ca danh sách quá dài, số quá lớn, quiz sai kiểu, cửa sổ nhập không tự bật ở khóa khác
// 2026-12-28: tạo file, nhập chương từ file: đọc file, vị trí lỗi, cửa sổ nhập

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { ApiError, AUTH_UNAUTHORIZED_EVENT, itemErrorMessages, setStoredToken } from '@/api/client';
import { CHAPTER_ITEM_LABELS, countContent, describeLesson, readChapterFile } from '@/lib/chapterFile';
import { fakeApi, type FakeRequest } from '@/test/fakeApi';
import type { CourseDetail } from '@/types/api';

const SAMPLE = readFileSync('public/chuong-mau.json', 'utf8');
const utf8 = (text: string) => new TextEncoder().encode(text);
const header = { format: 'llmoon-chapters', formatVersion: 1 };
const chapter = (title: string, ...lessons: unknown[]) => ({ title, lessons: lessons.length > 0 ? lessons : [{ title: 'Bài' }] });
const fileOf = (...chapters: unknown[]) => JSON.stringify({ ...header, chapters });
const errorsOf = (text: string) => readChapterFile(utf8(text)).errors;

describe('itemErrorMessages', () => {
  const messages = (path: string, labels: Record<string, string>) =>
    itemErrorMessages(new ApiError(400, 'Lỗi', undefined, { [path]: ['Sai.'] }), 'Hỏng', labels);

  it('keeps naming one level like the editors do', () => {
    expect(messages('questions[3].Options', { questions: 'Câu', passages: 'Bài đọc' })).toEqual(['Câu 4: Sai.']);
    expect(messages('passages[2].Content', { questions: 'Câu', passages: 'Bài đọc' })).toEqual(['Bài đọc 3: Sai.']);
    expect(messages('words[3]', { words: 'Dòng' })).toEqual(['Dòng 4: Sai.']);
    expect(messages('Words', { words: 'Dòng' })).toEqual(['Sai.']);
  });

  it('names every level, however the API writes the lists', () => {
    expect(messages('chapters[1].Lessons[2].Quiz.Questions[3].Answers', CHAPTER_ITEM_LABELS)).toEqual(['Chương 2, bài 3, câu 4: Sai.']);
    expect(messages('Chapters[0].lessons[0].quiz.passages[1].Content', CHAPTER_ITEM_LABELS)).toEqual(['Chương 1, bài 1, bài đọc 2: Sai.']);
    expect(messages('chapters[0].Other[4].Title', CHAPTER_ITEM_LABELS)).toEqual(['Chương 1: Sai.']);
  });
});

describe('readChapterFile', () => {
  it('reads the sample that authors download', () => {
    const { input, errors } = readChapterFile(utf8(SAMPLE));
    expect(errors).toBeNull();
    expect(countContent(input!)).toEqual({ chapters: 2, lessons: 3, words: 4, questions: 7 });
    expect(input!.chapters.flatMap((c) => c.lessons).map(describeLesson)).toEqual([
      'Chỉ có nội dung bài',
      '4 từ · 2 câu',
      '5 câu · 1 bài đọc · 5 phút',
    ]);
    expect(input).not.toHaveProperty('format');
  });

  it('takes a question answered with a number, and its formula as it is', () => {
    const quiz = { passPercent: 80, questions: [{ type: 'NumberAnswer', prompt: 'Tính $\\frac{1}{2}$', answers: ['0,5'] }] };
    const { input, errors } = readChapterFile(utf8(fileOf(chapter('Một', { title: 'Bài', quiz }))));
    expect(errors).toBeNull();
    expect(input!.chapters[0].lessons[0].quiz!.questions).toEqual(quiz.questions);
  });

  it('accepts a BOM, drops nulls, and cleans words like the editor', () => {
    const words = [{ text: '  你好 ', reading: ' ', meaningVi: 'xin  chào', example: null }];
    const { input } = readChapterFile(utf8('\uFEFF' + fileOf(chapter('Một', { title: 'Bài', videoUrl: null, quiz: null, words }))));
    expect(input!.chapters[0].lessons[0]).toEqual({
      title: 'Bài',
      words: [{ text: '你好', meaningVi: expect.stringMatching(/^xin +chào$/) }],
    });
  });

  it('sends no more than the file has: the API has the same size limit', () => {
    const text = fileOf(chapter('Một', { title: 'Bài', words: Array.from({ length: 200 }, (_, i) => ({ text: `${i}`, meaningVi: 'x' })) }));
    expect(JSON.stringify(readChapterFile(utf8(text)).input).length).toBeLessThan(text.length);
  });

  it('says when it is not UTF-8, empty, or not JSON', () => {
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...fileOf(chapter('Một'))].flatMap((c) => [c.charCodeAt(0) & 0xff, 0])]);
    expect(readChapterFile(utf16).errors).toEqual([expect.stringMatching(/không phải UTF-8/)]);
    expect(errorsOf(' \n')).toEqual(['File này không có dữ liệu.']);
    expect(errorsOf('{\n"a": 1,\n"b": x\n}')).toEqual([expect.stringMatching(/không phải JSON hợp lệ/)]);
  });

  it.each([
    ['Unexpected token x in JSON at position 14', ', lỗi ở khoảng dòng 3'],
    ['Expected double-quoted property name in JSON at position 14 (line 3 column 6)', ', lỗi ở khoảng dòng 3'],
    ['JSON.parse: unexpected character at line 3 column 6 of the JSON data', ', lỗi ở khoảng dòng 3'],
    // Quotes the file, and tells no place.
    [`Unexpected token 'x', "at line 9 "... is not valid JSON`, ''],
  ])('finds the line in "%s"', (message, place) => {
    vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
      throw new SyntaxError(message);
    });
    expect(errorsOf('{\n"a": 1,\n"b": x\n}')![0]).toContain(`File không phải JSON hợp lệ${place}. Hay gặp`);
    vi.restoreAllMocks();
  });

  it('refuses another format or version, and nothing else is reported then', () => {
    expect(errorsOf('[]')).toEqual([expect.stringMatching(/không phải file chương/)]);
    expect(errorsOf('{"chapters": 5}')).toEqual([expect.stringMatching(/không phải file chương/)]);
    expect(errorsOf('{"format": "llmoon-chapters", "formatVersion": 2, "chapters": 5}')).toEqual([expect.stringMatching(/"formatVersion": 1/)]);
    expect(errorsOf('{"format": "llmoon-chapters", "formatVersion": "1"}')).toEqual([expect.stringMatching(/"formatVersion": 1/)]);
  });

  it('names unknown, missing and wrong fields with their place', () => {
    const quiz = {
      passPercent: '80',
      passages: [{ content: 'x' }, { titel: 'x' }],
      questions: [
        { type: 'SingleChoice', prompt: 'x', options: ['a', 1], answers: ['a'] },
        { id: 'abc', type: 0, prompt: 'x', answers: ['a'], passageIndex: 0.5 },
        null,
      ],
    };
    expect(
      errorsOf(fileOf(chapter('Một'), { lessons: [{ title: 'Bài' }, { title: 'Bài', words: [{ text: 'a', mean: 'b' }], quiz }, { title: 5, toString: 1 }] }, { title: 'Ba', lessons: {} }))
    ).toEqual([
      'Chương 2: Thiếu trường "title".',
      'Chương 2, bài 2, từ 1: Không có trường "mean".',
      'Chương 2, bài 2, từ 1: Thiếu trường "meaningVi".',
      'Chương 2, bài 2: Trường "passPercent" phải là số nguyên, không có dấu ngoặc kép.',
      'Chương 2, bài 2, bài đọc 2: Không có trường "titel".',
      'Chương 2, bài 2, bài đọc 2: Thiếu trường "content".',
      'Chương 2, bài 2, câu 1: Trường "options" phải là danh sách chữ, dạng ["...", "..."].',
      'Chương 2, bài 2, câu 2: Không có trường "id".',
      'Chương 2, bài 2, câu 2: Trường "type" phải là "SingleChoice", "TypedAnswer" hoặc "NumberAnswer".',
      'Chương 2, bài 2, câu 2: Trường "passageIndex" phải là số nguyên, không có dấu ngoặc kép.',
      'Chương 2, bài 2, câu 3: Phải là một nhóm trường, dạng { ... }.',
      'Chương 2, bài 3: Không có trường "toString".',
      'Chương 2, bài 3: Trường "title" phải là chữ trong dấu ngoặc kép.',
      'Chương 3: Trường "lessons" phải là một danh sách, dạng [ ... ].',
    ]);
    expect(errorsOf(JSON.stringify({ ...header, author: 'x' }))).toEqual(['Không có trường "author".', 'Thiếu trường "chapters".']);
  });

  it.each([
    ['words', 200, 'Mỗi bài tối đa 200 từ, bài này có 201 từ.', 2],
    ['questions', 100, 'Quiz tối đa 100 câu hỏi, bài này có 101 câu.', 3],
    ['passages', 20, 'Quiz tối đa 20 bài đọc, bài này có 21 bài đọc.', 1],
  ])('checks each of the %s up to the limit, and none beyond it', (list, max, message, errorsPerItem) => {
    const errorsWith = (count: number) => {
      const items = Array.from({ length: count }, () => ({}));
      const question = { type: 'TypedAnswer', prompt: 'x', answers: ['a'] };
      const content = list === 'words' ? { words: items } : { quiz: { questions: [question], [list]: items } };
      return errorsOf(fileOf(chapter('Một'), chapter('Hai', { title: 'Bài' }, { title: 'Bài', ...content })))!;
    };
    expect(errorsWith(max)).toHaveLength(max * errorsPerItem);
    expect(errorsWith(max + 1)).toEqual([`Chương 2, bài 2: ${message}`]);
  });

  it('refuses whole numbers that the API cannot hold', () => {
    const withPercent = (passPercent: number) => fileOf(chapter('Một', { title: 'Bài', quiz: { passPercent, questions: [] } }));
    const error = 'Chương 1, bài 1: Số ở trường "passPercent" quá lớn hoặc quá nhỏ.';
    // Out of the range that authors may use, but that is up to the API.
    expect(errorsOf(withPercent(2147483647))).toBeNull();
    expect(errorsOf(withPercent(-2147483648))).toBeNull();
    for (const value of [2147483648, 3000000000, -2147483649, 1e300]) expect(errorsOf(withPercent(value))).toEqual([error]);
  });

  it.each([[[]], ['abc'], [5]])('says which field is not an object: %j', (quiz) => {
    expect(errorsOf(fileOf(chapter('Một', { title: 'Bài', quiz })))).toEqual([
      'Chương 1, bài 1: Trường "quiz" phải là một nhóm trường, dạng { ... }.',
    ]);
  });

  it('beyond a limit reports only that', () => {
    const wrong = (count: number) => Array.from({ length: count }, () => ({ wrong: 1 }));
    expect(errorsOf(fileOf(...wrong(21)))).toEqual(['Mỗi lần nhập tối đa 20 chương, file này có 21 chương.']);
    expect(errorsOf(fileOf(chapter('A'), chapter('B', ...wrong(101))))).toEqual(['Mỗi chương tối đa 100 bài, chương 2 có 101 bài.']);
    expect(errorsOf(fileOf(chapter('A', ...wrong(100)), chapter('B', ...wrong(100)), chapter('C')))).toEqual([
      'Mỗi lần nhập tối đa 200 bài, file này có 201 bài.',
    ]);
  });
});

const author = { id: 'u-author', email: 'a@example.test', displayName: 'Miz', role: 'Author', createdAt: '2026-01-01T00:00:00Z' };
const storedChapter = (title: string) => ({ id: title, title, orderIndex: 1, lessons: [] });
const course = (extra: Partial<CourseDetail> = {}) =>
  ({
    id: 'c-1', ownerId: author.id, ownerName: 'Miz', slug: 'khoa', title: 'Khóa thử', description: '', level: 'Beginner',
    languageCode: 'zh', languageName: 'Tiếng Trung', track: null, status: 'Draft', visibility: 'Public', orderIndex: 1,
    chapterCount: 0, lessonCount: 0, completedLessons: 0, progressPercent: 0, isEnrolled: false, sequentialLock: false,
    chapters: [], ...extra,
  }) as CourseDetail;
const problem = (status: number, body: object = {}) => new Response(JSON.stringify(body), { status });

const IMPORT = 'POST /api/manage/courses/c-1/chapters/import';
const DETAIL = 'GET /api/manage/courses/c-1';

afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

/** jsdom cannot read a file as bytes, every browser can. */
function jsonFile(content: string, name: string) {
  const file = new File([content], name, { type: 'application/json' });
  file.arrayBuffer = async () => utf8(content).buffer as ArrayBuffer;
  return file;
}

/** `routes` can be changed while the page is open. */
async function openDialog(extra: Record<string, (req: FakeRequest) => unknown> = {}, detail = course()) {
  setStoredToken('jwt');
  const routes: Record<string, (req: FakeRequest) => unknown> = {
    'GET /api/auth/me': () => author,
    'GET /api/languages': () => [],
    'GET /api/manage/courses': () => [detail],
    [DETAIL]: () => detail,
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', '/manage/courses/c-1');
  render(<App />);
  const actor = userEvent.setup();
  await actor.click(await screen.findByRole('button', { name: 'Nhập từ file' }));
  const dialog = within(screen.getByRole('dialog'));
  return {
    routes,
    actor,
    dialog,
    choose: (content: string, name = 'chuong.json') =>
      actor.upload(dialog.getByLabelText(/Chọn file JSON/), jsonFile(content, name)),
    importButton: () => dialog.getByRole<HTMLButtonElement>('button', { name: 'Nhập vào khóa học' }),
    imports: () => calls.filter((c) => `${c.method} ${c.path}` === IMPORT),
  };
}

describe('Import dialog', () => {
  it('shows what is in the file, imports it, closes and shows the new chapters', async () => {
    const { routes, actor, dialog, choose, importButton, imports } = await openDialog();
    expect(dialog.getByRole('link', { name: 'Tải file mẫu' })).toHaveAttribute('href', '/chuong-mau.json');
    expect(importButton()).toBeDisabled();

    await choose(SAMPLE, 'mau.json');
    expect(await dialog.findByText('File có 2 chương, 3 bài, 4 từ, 7 câu hỏi.')).toBeInTheDocument();
    expect(dialog.getByText('File: mau.json')).toBeInTheDocument();
    expect(dialog.getByText('Chương mẫu 2: Đề luyện nhỏ')).toBeInTheDocument();
    expect(dialog.getByText('5 câu · 1 bài đọc · 5 phút')).toBeInTheDocument();
    expect(dialog.queryByText(/đang xuất bản/)).not.toBeInTheDocument();

    routes[IMPORT] = () => ({ chapters: 2, lessons: 3, words: 4, questions: 7 });
    routes[DETAIL] = () => course({ chapters: [storedChapter('Chương vừa nhập')] as unknown as CourseDetail['chapters'] });
    await actor.click(importButton());

    expect(await screen.findByText('Đã nhập 2 chương, 3 bài, 4 từ, 7 câu hỏi vào cuối khóa học.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Chương vừa nhập/ })).toBeInTheDocument();
    expect(imports()).toHaveLength(1);
    expect(imports()[0].body).toEqual(readChapterFile(utf8(SAMPLE)).input);
  });

  it('warns about a published course, without blocking', async () => {
    const { dialog, choose, importButton } = await openDialog({}, course({ status: 'Published' }));
    expect(dialog.getByText(/người học thấy ngay/)).toBeInTheDocument();
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
  });

  it('lists at most 50 errors, and reads the same file again once it is corrected', async () => {
    const { dialog, choose, importButton } = await openDialog();
    await choose(fileOf(chapter('Một', ...Array.from({ length: 51 }, () => ({})))));
    const alert = await dialog.findByRole('alert');
    expect(alert).toHaveTextContent('Có 51 lỗi, hiện 50 lỗi đầu:');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(50);
    expect(importButton()).toBeDisabled();
    // Otherwise the browser would not report choosing the same file.
    expect(dialog.getByLabelText<HTMLInputElement>(/Chọn file JSON/).value).toBe('');

    await choose(fileOf(chapter('Một')));
    expect(await dialog.findByText('File có 1 chương, 1 bài, 0 từ, 0 câu hỏi.')).toBeInTheDocument();
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('refuses a file over 5 MB', async () => {
    const { dialog, choose, importButton } = await openDialog();
    await choose(' '.repeat(5 * 1024 * 1024 + 1));
    expect(await dialog.findByText('File quá lớn, tối đa 5 MB.')).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it('says where the API found errors, and keeps the summary', async () => {
    const { actor, dialog, choose, importButton } = await openDialog({
      [IMPORT]: () =>
        problem(400, {
          detail: 'Dữ liệu không hợp lệ.',
          errors: { 'chapters[1].Lessons[0].Quiz.questions[2].Answers': ['Đáp án sai.'], 'chapters[0].Title': ['Tên quá dài.'] },
        }),
    });
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
    await actor.click(importButton());
    expect(await dialog.findByText('Chương 2, bài 1, câu 3: Đáp án sai.')).toBeInTheDocument();
    expect(dialog.getByText('Chương 1: Tên quá dài.')).toBeInTheDocument();
    expect(dialog.getByText('File có 2 chương, 3 bài, 4 từ, 7 câu hỏi.')).toBeInTheDocument();
    expect(importButton()).toBeEnabled();
  });

  it('shows the message of a 409', async () => {
    const { actor, dialog, choose, importButton } = await openDialog({ [IMPORT]: () => problem(409, { detail: 'Khóa học đã có chương "Một".' }) });
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
    await actor.click(importButton());
    expect(await dialog.findByText('Khóa học đã có chương "Một".')).toBeInTheDocument();
  });

  it('does not open again for another course after the first one was lost', async () => {
    const other = course({ id: 'c-2', slug: 'khoa-2', title: 'Khóa khác' });
    const { routes, actor, choose, importButton } = await openDialog({
      'GET /api/manage/courses': () => [course(), other],
      'GET /api/manage/courses/c-2': () => other,
      [IMPORT]: () => problem(409, { detail: 'Trùng.' }),
    });
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
    // Loading the course again after the 409 finds that this author may not see it any more.
    routes[DETAIL] = () => problem(403, { detail: 'Bạn không có quyền.' });
    await actor.click(importButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await actor.click(screen.getByRole('button', { name: /Đổi khóa học/ }));
    await actor.click(screen.getByRole('link', { name: 'Khóa khác' }));
    expect(await screen.findByRole('heading', { name: 'Khóa khác' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Nhập từ file' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('tells an API without this route from a course that is gone', async () => {
    const { routes, actor, dialog, choose, importButton } = await openDialog();
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
    await actor.click(importButton());
    expect(await dialog.findByText(/Máy chủ đang cập nhật nên chưa nhập được/)).toBeInTheDocument();

    const gone = () => problem(404, { detail: 'Không tìm thấy khóa học.' });
    routes[IMPORT] = gone;
    routes[DETAIL] = gone;
    await actor.click(importButton());
    expect(await dialog.findByText('Không tìm thấy khóa học.')).toBeInTheDocument();
    expect(dialog.queryByText(/Máy chủ đang cập nhật/)).not.toBeInTheDocument();
  });

  it('after a lost answer, blocks importing until the course is loaded again', async () => {
    const { routes, actor, dialog, choose, importButton, imports } = await openDialog();
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());

    let answer: (value: unknown) => void = () => {};
    routes[IMPORT] = () => Promise.reject(new TypeError('Failed to fetch'));
    routes[DETAIL] = () => new Promise((resolve) => (answer = resolve));
    await actor.click(importButton());

    expect(await dialog.findByText('Đang tải lại danh sách chương để kiểm tra...')).toBeInTheDocument();
    expect(dialog.getByRole('alert')).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
    await actor.click(importButton());
    expect(imports()).toHaveLength(1);

    answer(course({ chapters: [storedChapter('Chương đã lưu')] as unknown as CourseDetail['chapters'] }));
    expect(await dialog.findByText(/Khóa học đang có: Chương đã lưu\./)).toBeInTheDocument();
    expect(importButton()).toBeEnabled();
  });

  it('when loading again fails too, stays blocked and offers to try again', async () => {
    const { routes, actor, dialog, choose, importButton } = await openDialog();
    await choose(SAMPLE);
    await waitFor(() => expect(importButton()).toBeEnabled());
    const lost = () => Promise.reject(new TypeError('Failed to fetch'));
    routes[IMPORT] = lost;
    routes[DETAIL] = lost;
    await actor.click(importButton());
    const reload = await dialog.findByRole('button', { name: 'Tải lại' }, { timeout: 5000 });
    expect(importButton()).toBeDisabled();

    routes[DETAIL] = () => course();
    await actor.click(reload);
    expect(await dialog.findByText('Khóa học chưa có chương nào, bạn có thể nhập lại.')).toBeInTheDocument();
    expect(importButton()).toBeEnabled();
  });
});
