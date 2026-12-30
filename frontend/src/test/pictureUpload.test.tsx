// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca mô tả có [ ], hình viết kiểu khác, "Bỏ hình" không gỡ hết, siêu dữ liệu PNG, chính hàm shrinkPicture; getData giả theo loại
// 2026-12-30: tạo file, chèn hình khi soạn: nút, dán, kéo thả; gõ tiếp hay sang câu khác lúc đang tải; tải lỗi; hình trong nháp chưa có trên web; thu nhỏ hình

import { createHash } from 'node:crypto';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, setStoredToken } from '@/api/client';
import { lessonDraftKey } from '@/lib/authorDraft';
import { encodeSmall, encodingsFor, hasMetadata, PictureError, shrinkPicture } from '@/lib/shrinkPicture';
import { closeApp, openApp, openQuizEditor, openRow, QUIZ_API, typedQuestion } from '@/test/quizEditor';
import type { FakeRequest } from '@/test/fakeApi';
import type { ManageQuiz } from '@/types/api';

vi.mock('@/lib/shrinkPicture', async (load) => {
  const real = await load<typeof import('@/lib/shrinkPicture')>();
  // jsdom cannot draw. What is drawn was tried in a real browser; the function itself has its own cases at the end.
  return { ...real, shrinkPicture: vi.fn(async (file: File) => file) };
});

const POST = 'POST /images';
let count = 0;
/** Every one is new: the tab remembers what it has uploaded. */
function newPicture(name = 'a.png') {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ++count, count >> 8]);
  const path = `/images/${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.png`;
  return { file: new File([bytes], name, { type: 'image/png' }), path, code: `![Mô tả hình](${path})` };
}
const storedPath = (n: number) => `/images/${n.toString(16).padStart(32, '0')}.png`;
const html = () => new Response('<!doctype html><title>Web</title>', { status: 200 });

const quizOf = (...prompts: string[]): ManageQuiz => ({
  version: 1, passPercent: 80, timeLimitMinutes: null, passages: [],
  questions: prompts.map((prompt, i) => ({ ...typedQuestion(`q-${i + 1}`, null), prompt })),
});
const box = (name: string | RegExp = /^Câu hỏi/) => screen.getByRole<HTMLTextAreaElement>('textbox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const save = () => button('Lưu quiz');
const files = () => document.querySelector<HTMLInputElement>('input[aria-label="Chọn hình để chèn"]')!;
const choose = (...list: File[]) => fireEvent.change(files(), { target: { files: list } });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));
const pending = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => ([resolve, reject] = [done, fail]));
  return { promise, resolve, reject };
};
const transfer = (list: File[], text = '') => ({
  types: [...(list.length ? ['Files'] : []), ...(text ? ['text/plain'] : [])],
  files: list,
  getData: (type: string) => (type === 'text/plain' ? text : ''),
  dropEffect: '',
});

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:local');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(shrinkPicture).mockReset().mockImplementation(async (file: File) => file);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  closeApp();
});

describe('Putting a picture into a question', () => {
  it('goes to the cursor, can be described at once, and holds back saving until it is on the web', async () => {
    const { file, path, code } = newPicture();
    const answer = pending<object>();
    const { routes, calls, puts } = await openQuizEditor(quizOf('Tính góc A.'), { [POST]: () => answer.promise });
    routes[`PUT ${QUIZ_API}`] = quizOf('x');
    box().focus();
    box().setSelectionRange(5, 5);
    choose(file);
    await waitFor(() => expect(box().value).toBe(`Tính ${code}góc A.`));
    expect(box().value.slice(box().selectionStart, box().selectionEnd)).toBe('Mô tả hình');
    expect(screen.getByText(/Đang tải hình/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    // From this device: the store would remember for a minute that it is not there yet.
    expect(document.querySelector('img[src="blob:local"]')).not.toBeNull();
    expect(document.querySelector(`img[src="${path}"]`)).toBeNull();

    answer.resolve({ path });
    await waitFor(() => expect(save()).toBeEnabled());
    expect(screen.queryByText(/Đang tải hình/)).toBeNull();
    fireEvent.click(save());
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0].questions[0].prompt).toBe(`Tính ${code}góc A.`);
    expect(calls.filter((c) => c.path === '/images')).toHaveLength(1);
    expect(calls.find((c) => c.path === '/images')!.authorization).toBe('Bearer jwt');
  });

  it('asks for a description, but does not insist', async () => {
    const { file, path } = newPicture();
    await openQuizEditor(quizOf('a'), { [POST]: { path } });
    choose(file);
    await screen.findByText(/Hình chưa có mô tả.*Đừng để lộ đáp án/);
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.change(box(), { target: { value: `a![tam giác](${path})` } });
    expect(screen.queryByText(/Hình chưa có mô tả/)).toBeNull();
  });

  it('works by pasting, but leaves text to the browser, also with a picture next to it', async () => {
    const { file, code, path } = newPicture();
    await openQuizEditor(quizOf('a'), { [POST]: { path } });
    box().focus();
    // fireEvent says false when the browser is kept from doing it itself.
    expect(fireEvent.paste(box(), { clipboardData: transfer([], 'chữ') })).toBe(true);
    expect(fireEvent.paste(box(), { clipboardData: transfer([file], 'từ Word') })).toBe(true);
    await settle();
    expect(box().value).toBe('a');
    expect(fireEvent.paste(box(), { clipboardData: transfer([file]) })).toBe(false);
    await waitFor(() => expect(box().value).toContain(code));
  });

  it('works by dropping several at once; a file that misses the field changes nothing', async () => {
    const [one, two] = [newPicture(), newPicture()];
    await openQuizEditor(quizOf('a'), { [POST]: () => pending().promise });
    for (const place of [document.body, screen.getByRole('heading', { level: 1 })]) {
      expect(fireEvent.dragOver(place, { dataTransfer: transfer([one.file]) })).toBe(false);
      expect(fireEvent.drop(place, { dataTransfer: transfer([one.file]) })).toBe(false);
    }
    // Text that is dragged is none of our business.
    expect(fireEvent.drop(box(), { dataTransfer: transfer([], 'chữ') })).toBe(true);
    await settle();
    expect(box().value).toBe('a');

    expect(fireEvent.drop(box(), { dataTransfer: transfer([one.file, two.file]) })).toBe(false);
    await waitFor(() => expect(box().value).toBe(`a${one.code}\n${two.code}`));
    fireEvent.drop(box(), { dataTransfer: transfer(Array(11).fill(one.file)) });
    await screen.findByText('Mỗi lần chèn tối đa 10 hình.');
  });

  it('does not go into a formula or another picture', async () => {
    const { file, code } = newPicture();
    const text = `$x^2$ ![b](${storedPath(1)})`;
    await openQuizEditor(quizOf(text), { [POST]: () => pending().promise });
    box().focus();
    box().setSelectionRange(2, 2);
    choose(file);
    await waitFor(() => expect(box().value).toBe(`$x^2$${code} ![b](${storedPath(1)})`));
  });

  it('says that there is no room before it does anything', async () => {
    const { calls } = await openQuizEditor(quizOf('x'.repeat(950)));
    choose(newPicture().file);
    await screen.findByText(/chỉ nhận tối đa 1000 ký tự/);
    expect(shrinkPicture).not.toHaveBeenCalled();
    expect(calls.some((c) => c.path === '/images')).toBe(false);
    expect(box().value).toBe('x'.repeat(950));
  });

  it('tells what is wrong with a file and still takes the others', async () => {
    const good = newPicture();
    vi.mocked(shrinkPicture).mockImplementation(async (file) => {
      if (file.name === 'hong.png') throw new PictureError('Không mở được "hong.png".');
      return file;
    });
    await openQuizEditor(quizOf('a'), { [POST]: { path: good.path } });
    choose(new File(['x'], 'hong.png'));
    await screen.findByText('Không mở được "hong.png".');
    expect(box().value).toBe('a');
    choose(new File(['x'], 'hong.png'), good.file);
    await waitFor(() => expect(box().value).toBe(`a${good.code}`));
    expect(screen.getByText('Không mở được "hong.png".')).toBeInTheDocument();
    fireEvent.click(button('Đóng'));
    expect(screen.queryByText('Không mở được "hong.png".')).toBeNull();
  });

  it('explains why it cannot work on an http page', async () => {
    await openQuizEditor(quizOf('a'));
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    choose(newPicture().file);
    await screen.findByText(/địa chỉ http nên trình duyệt không cho tải hình/);
    expect(box().value).toBe('a');
    expect(save()).toBeEnabled();
  });
});

describe('Going on while a picture is on its way', () => {
  it('uploads in the background of another question, and saving still waits', async () => {
    const { file, code, path } = newPicture();
    const answer = pending<object>();
    await openQuizEditor(quizOf('một', 'hai'), { [POST]: () => answer.promise });
    choose(file);
    await waitFor(() => expect(box().value).toBe(`một${code}`));
    openRow('Câu 2');
    expect(box().value).toBe('hai');
    expect(save()).toBeDisabled();
    answer.resolve({ path });
    await waitFor(() => expect(save()).toBeEnabled());
    expect(box().value).toBe('hai');
    openRow('Câu 1');
    expect(box().value).toBe(`một${code}`);
  });

  it('puts nothing anywhere when the question was left before the picture was ready', async () => {
    const { file } = newPicture();
    const shrunk = pending<Blob>();
    vi.mocked(shrinkPicture).mockReturnValue(shrunk.promise);
    const { calls } = await openQuizEditor(quizOf('một', 'hai'));
    choose(file);
    await waitFor(() => expect(save()).toBeDisabled());
    openRow('Câu 2');
    shrunk.resolve(file);
    await screen.findByText(/hình chưa được chèn/);
    expect(box().value).toBe('hai');
    openRow('Câu 1');
    expect(box().value).toBe('một');
    expect(save()).toBeEnabled();
    expect(calls.some((c) => c.path === '/images')).toBe(false);
  });

  it('goes to where the author is typing by then, and the next letter does not replace the description', async () => {
    const user = userEvent.setup();
    const { file, code } = newPicture();
    const shrunk = pending<Blob>();
    vi.mocked(shrinkPicture).mockReturnValue(shrunk.promise);
    await openQuizEditor(quizOf('một'), { [POST]: () => pending().promise });
    await user.click(box());
    choose(file);
    await user.type(box(), ' hai');
    shrunk.resolve(file);
    await waitFor(() => expect(box().value).toBe(`một hai${code}`));
    await user.keyboard(' ba');
    expect(box().value).toBe(`một hai${code} ba`);
  });

  it('gives the cursor back to another field', async () => {
    const { file, code } = newPicture();
    const shrunk = pending<Blob>();
    vi.mocked(shrinkPicture).mockReturnValue(shrunk.promise);
    await openQuizEditor(quizOf('một'), { [POST]: () => pending().promise });
    box().focus();
    box().setSelectionRange(3, 3);
    choose(file);
    box(/^Giải thích/).focus();
    shrunk.resolve(file);
    await waitFor(() => expect(box().value).toBe(`một${code}`));
    expect(box(/^Giải thích/)).toHaveFocus();
  });

  it('lets go of a picture that was taken out of the text', async () => {
    const { file } = newPicture();
    await openQuizEditor(quizOf('một'), { [POST]: () => pending().promise });
    choose(file);
    await waitFor(() => expect(box().value).toContain('/images/'));
    expect(save()).toBeDisabled();
    fireEvent.change(box(), { target: { value: 'một' } });
    expect(save()).toBeEnabled();
  });
});

describe('An upload that fails', () => {
  it('can be tried again without choosing the file again, or be given up', async () => {
    const [one, two] = [newPicture(), newPicture()];
    const { routes, calls } = await openQuizEditor(quizOf('một', 'hai'), {
      [POST]: () => new Response(JSON.stringify({ title: 'Kho hình đang bận.' }), { status: 503 }),
    });
    choose(one.file);
    await screen.findByText(/Kho hình đang bận/);
    expect(save()).toBeDisabled();
    expect(box().value).toBe(`một${one.code}`);
    // Out of reach of the question it belongs to.
    openRow('Câu 2');
    routes[POST] = { path: one.path };
    fireEvent.click(button('Thử lại'));
    await waitFor(() => expect(save()).toBeEnabled());
    expect(calls.filter((c) => c.path === '/images')).toHaveLength(2);

    routes[POST] = () => Promise.reject(new TypeError('offline'));
    choose(two.file);
    await screen.findByText(/Không kết nối được máy chủ/);
    openRow('Câu 1');
    fireEvent.click(button('Bỏ hình'));
    expect(save()).toBeEnabled();
    expect(box().value).toBe(`một${one.code}`);
    openRow('Câu 2');
    expect(box().value).toBe('hai');
  });

  const refused = () => new Response(JSON.stringify({ title: 'Kho hình đang bận.' }), { status: 503 });

  it('is shown with its description as it was written, and can be given up with brackets in it', async () => {
    const { file, path, code } = newPicture();
    await openQuizEditor(quizOf('một '), { [POST]: refused });
    choose(file);
    await screen.findByText(/Kho hình đang bận/);
    const alt = 'Đoạn "AB" [0, 1]';
    fireEvent.change(box(), { target: { value: box().value.replace(code, `![${alt}](${path})`) } });
    expect(screen.getByText(alt)).toBeInTheDocument();
    fireEvent.click(button('Bỏ hình'));
    expect(box().value).toBe('một ');
    expect(save()).toBeEnabled();
  });

  it('keeps saving locked while its code is still in the text', async () => {
    const { file, path, code } = newPicture();
    await openQuizEditor(quizOf('một '), { [POST]: refused });
    choose(file);
    await screen.findByText(/Kho hình đang bận/);
    fireEvent.change(box(), { target: { value: `một ${code} ![góc [A](${path})` } });
    fireEvent.click(button('Bỏ hình'));
    expect(box().value).toBe(`một  ![góc [A](${path})`);
    expect(save()).toBeDisabled();
    expect(screen.getByText(/vẫn còn trong chữ.*tự xóa/)).toHaveTextContent(path);
    fireEvent.change(box(), { target: { value: 'một' } });
    expect(save()).toBeEnabled();
    expect(screen.queryByText(/vẫn còn trong chữ/)).toBeNull();
  });

  it('does not hold back a quiz that does not send it: an option of another type of question', async () => {
    const { file, path } = newPicture();
    const choice = { ...typedQuestion('q-1', null), type: 'SingleChoice' as const, options: ['a', 'b'], answers: ['a'] };
    await openQuizEditor({ ...quizOf(), questions: [choice] }, { [POST]: refused });
    const option = screen.getByRole<HTMLInputElement>('textbox', { name: 'Câu 1: lựa chọn 2' });
    option.focus();
    fireEvent.paste(option, { clipboardData: transfer([file]) });
    await waitFor(() => expect(option.value).toContain(path));
    await screen.findByText(/Kho hình đang bận/);
    expect(save()).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Loại câu 1' }), { target: { value: 'TypedAnswer' } });
    expect(save()).toBeEnabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Loại câu 1' }), { target: { value: 'SingleChoice' } });
    expect(save()).toBeDisabled();
  });

  it.each<[string, () => Response, RegExp]>([
    ['the start page of the web', html, /Kho hình chưa chạy trên bản web này/],
    ['nothing', () => new Response(null, { status: 405 }), /Kho hình chưa chạy trên bản web này/],
    ['another path', () => Response.json({ path: storedPath(9) }), /Kho hình trả lời không đúng/],
  ])('is noticed when the answer is %s', async (_, answer, message) => {
    await openQuizEditor(quizOf('a'), { [POST]: answer });
    choose(newPicture().file);
    await screen.findByText(message);
    expect(save()).toBeDisabled();
  });

  it('sends it again by itself when the same person has a new token by now', async () => {
    const token = (n: number) => `h.${btoa(JSON.stringify({ sub: 'u-1', n }))}.s`;
    const { file, path } = newPicture();
    const { routes, calls } = await openQuizEditor(quizOf('a'));
    setStoredToken(token(1));
    routes[POST] = ({ authorization }: FakeRequest) => {
      if (authorization === `Bearer ${token(2)}`) return { path };
      setStoredToken(token(2));
      return Response.json({ title: 'x' }, { status: 401 });
    };
    choose(file);
    await waitFor(() => expect(calls.filter((c) => c.path === '/images')).toHaveLength(2));
    await waitFor(() => expect(save()).toBeEnabled());
  });
});

describe('Uploading again', () => {
  it('sends a picture that the quiz already has, so that the store knows it is wanted; only once an hour', async () => {
    const { file, path } = newPicture();
    const { calls } = await openQuizEditor(quizOf(`a ![b](${path})`), { [POST]: { path } });
    const posts = () => calls.filter((c) => c.path === '/images' && c.method === 'POST').length;
    choose(file);
    await waitFor(() => expect(posts()).toBe(1));
    await waitFor(() => expect(save()).toBeEnabled());
    choose(file);
    await waitFor(() => expect(box().value.split(path)).toHaveLength(4));
    await settle();
    expect(posts()).toBe(1);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 60 * 60 * 1000);
    choose(file);
    await waitFor(() => expect(posts()).toBe(2));
  });
});

describe('Saving a text with a picture that may not be there', () => {
  const open = async (answer: unknown, n: number) => {
    const app = await openQuizEditor(quizOf('một', 'hai'), { [`GET ${storedPath(n)}`]: answer });
    app.routes[`PUT ${QUIZ_API}`] = quizOf('x');
    openRow('Câu 2');
    fireEvent.change(box(), { target: { value: `hai ![b](${storedPath(n)})` } });
    fireEvent.click(save());
    return app;
  };

  it('stops at a clear 404 and leads to the question', async () => {
    const { puts } = await open(new Response(null, { status: 404 }), 101);
    const message = await screen.findByRole('button', { name: /Câu 2: Hình "b" chưa được tải lên/ });
    expect(puts()).toEqual([]);
    openRow('Câu 1');
    fireEvent.click(message);
    expect(box().value).toContain('hai');
  });

  it.each<[string, unknown, number]>([
    ['it is there', () => new Response('x', { headers: { 'Content-Type': 'image/png' } }), 102],
    ['the web has no store and answers with its start page', html, 103],
    ['the store is busy', () => new Response(null, { status: 503 }), 104],
    ['there is no answer', () => Promise.reject(new TypeError('offline')), 105],
  ])('goes on when %s', async (_, answer, n) => {
    const { puts } = await open(answer, n);
    await waitFor(() => expect(puts()).toHaveLength(1));
  });

  it('does not look up what the server has already', async () => {
    const { routes, calls, puts } = await openQuizEditor(quizOf(`a ![b](${storedPath(106)})`));
    routes[`PUT ${QUIZ_API}`] = quizOf('x');
    fireEvent.change(box(), { target: { value: `ab ![c](${storedPath(106)})` } });
    fireEvent.click(save());
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(calls.some((c) => c.path === storedPath(106))).toBe(false);
  });
});

describe('A lesson', () => {
  const PUT = 'PUT /api/manage/lessons/l-1';
  const open = async (routes: Record<string, unknown>) => {
    const app = openApp('/manage/courses/c-1?lesson=l-1', routes);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa bài giảng' }));
    await screen.findByRole('textbox', { name: 'Soạn thảo Markdown' });
    return app;
  };

  it('takes pictures the same way, and Enter does not save it too early', async () => {
    const { file, path, code } = newPicture();
    const answer = pending<object>();
    const { calls } = await open({ [POST]: () => answer.promise, [PUT]: { id: 'l-1' } });
    const text = box('Soạn thảo Markdown');
    text.focus();
    text.setSelectionRange(4, 4);
    fireEvent.paste(text, { clipboardData: transfer([file]) });
    await waitFor(() => expect(text.value).toBe(`Nội ${code}dung bài`));
    expect(button('Lưu bài học')).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Sửa bài giảng' }));
    await settle();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    answer.resolve({ path });
    await waitFor(() => expect(button('Lưu bài học')).toBeEnabled());
    fireEvent.click(button('Lưu bài học'));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(within(document.body).queryByText(/Đang tải hình/)).toBeNull();
  });

  it('keeps its draft when a picture in it never arrived', async () => {
    const missing = storedPath(107);
    const { calls } = await open({ [`GET ${missing}`]: new Response(null, { status: 404 }), [PUT]: { id: 'l-1' } });
    fireEvent.change(box('Soạn thảo Markdown'), { target: { value: `![hình thang](${missing})` } });
    fireEvent.click(button('Lưu bài học'));
    await screen.findByText(/Hình "hình thang" chưa được tải lên/);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    await waitFor(() => expect(localStorage.getItem(lessonDraftKey('u-1', 'l-1'))).toContain(missing));
  });
});

describe('A lesson with a picture that is written in another way', () => {
  const PUT = 'PUT /api/manage/lessons/l-1';
  const open = async (routes: Record<string, unknown>) => {
    const app = openApp('/manage/courses/c-1?lesson=l-1', { [PUT]: { id: 'l-1' }, ...routes });
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa bài giảng' }));
    await screen.findByRole('textbox', { name: 'Soạn thảo Markdown' });
    const write = (value: string) => fireEvent.change(box('Soạn thảo Markdown'), { target: { value } });
    return { ...app, write, saved: () => app.calls.some((c) => c.method === 'PUT') };
  };
  const WAYS: [string, (path: string) => string][] = [
    ['a line break in the description', (path) => `![Đoạn\nAB](${path})`],
    ['a title', (path) => `![a](${path} "t")`],
    ['a reference', (path) => `![a][x]\n\n[x]: ${path}`],
    ['angle brackets', (path) => `![a](<${path}>)`],
    ['two levels of brackets', (path) => `![a [b [c]]](${path})`],
  ];

  it.each(WAYS)('%s: is looked up before saving', async (_, write) => {
    const missing = storedPath(200 + count++);
    const app = await open({ [`GET ${missing}`]: new Response(null, { status: 404 }) });
    app.write(write(missing));
    fireEvent.click(button('Lưu bài học'));
    expect(await screen.findByText(/chưa được tải lên/)).toHaveTextContent(missing);
    expect(app.saved()).toBe(false);
  });

  it.each(WAYS)('%s: cannot be saved after "Bỏ hình" until its code is gone', async (_, write) => {
    const { file, path } = newPicture();
    const app = await open({ [POST]: () => new Response(null, { status: 503 }) });
    choose(file);
    await screen.findByText(/Chưa tải được hình lên/);
    app.write(write(path));
    fireEvent.click(button('Bỏ hình'));
    expect(button('Lưu bài học')).toBeDisabled();
    expect(screen.getByText(/vẫn còn trong chữ.*tự xóa/)).toHaveTextContent(path);
    app.write('x');
    expect(button('Lưu bài học')).toBeEnabled();
  });

  it('brackets in the description: "Bỏ hình" takes it out, and it is looked up', async () => {
    const { file, path, code } = newPicture();
    const app = await open({ [POST]: () => new Response(null, { status: 503 }), [`GET ${path}`]: new Response(null, { status: 404 }) });
    app.write('Xem ');
    choose(file);
    await screen.findByText(/Chưa tải được hình lên/);
    const changed = box('Soạn thảo Markdown').value.replace(code, `![Đoạn [0, 1]](${path})`);
    app.write(changed);
    fireEvent.click(button('Bỏ hình'));
    expect(box('Soạn thảo Markdown').value).toBe('Xem ');
    expect(button('Lưu bài học')).toBeEnabled();
    app.write(changed.replace('Xem', 'Nhìn'));
    // It is still known to have failed.
    expect(button('Lưu bài học')).toBeDisabled();
  });

  it('a picture of another site with the same kind of name is none of ours', async () => {
    const path = storedPath(300);
    const app = await open({ [`GET ${path}`]: new Response(null, { status: 404 }) });
    app.write(`![a](https://other.test${path}) ![b](//other.test${path})`);
    fireEvent.click(button('Lưu bài học'));
    await waitFor(() => expect(app.saved()).toBe(true));
    expect(app.calls.some((c) => c.path === path)).toBe(false);
  });
});

describe('Making a picture smaller', () => {
  const sizes = (width: number, height: number) => encodingsFor(width, height).map((e) => [e.width, e.height, e.quality]);

  it('lowers the quality first and then the size, never below 800 and never makes it larger', () => {
    expect(sizes(4000, 3000)).toEqual([
      [1600, 1200, 0.85], [1600, 1200, 0.7], [1600, 1200, 0.55], [1280, 960, 0.55], [1024, 768, 0.55], [819, 614, 0.55], [800, 600, 0.55],
    ]);
    expect(sizes(300, 900)).toEqual([[300, 900, 0.85], [300, 900, 0.7], [300, 900, 0.55], [267, 800, 0.55]]);
    expect(sizes(500, 20)).toEqual([[500, 20, 0.85], [500, 20, 0.7], [500, 20, 0.55]]);
    expect(sizes(50_000, 1)[0]).toEqual([1600, 1, 0.85]);
  });

  it('stops at about 200 KB, and gives up above 500 KB', async () => {
    const encode = (...kilobytes: number[]) => vi.fn(async () => new Blob([new Uint8Array(kilobytes.shift()! * 1024)]));
    const good = encode(400, 190);
    expect((await encodeSmall(1600, 1600, good))?.size).toBe(190 * 1024);
    expect(good).toHaveBeenCalledTimes(2);
    expect((await encodeSmall(500, 500, encode(900, 700, 450)))?.size).toBe(450 * 1024);
    expect(await encodeSmall(500, 500, encode(900, 700, 501))).toBeNull();
  });

  const chunk = (name: string, length: number) => [0, 0, 0, length, ...new TextEncoder().encode(name), ...Array(length).fill(1), 0, 0, 0, 0];
  const png = (...chunks: number[][]) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat()]);

  it('finds what a program has written into a PNG, also in a broken one', () => {
    for (const name of ['eXIf', 'iTXt', 'zTXt', 'tEXt']) {
      expect(hasMetadata(png(chunk('IHDR', 13), chunk(name, 4), chunk('IEND', 0)))).toBe(true);
      // Some programs write it behind the picture.
      expect(hasMetadata(png(chunk('IHDR', 13), chunk('IDAT', 9), chunk(name, 0), chunk('IEND', 0)))).toBe(true);
    }
    expect(hasMetadata(png(chunk('IHDR', 13), chunk('pHYs', 9), chunk('IDAT', 9), chunk('IEND', 0)))).toBe(false);
    expect(hasMetadata(png([255, 255, 255, 255, 65, 65, 65, 65]))).toBe(false);
    expect(hasMetadata(png([0, 0]))).toBe(false);
  });

  describe('from the file to what is uploaded', () => {
    /** Everything that was drawn: the types that were asked for, and what colour was below the picture. */
    const setUp = ({ canWriteWebp = true, side = 400 } = {}) => {
      const drawn: { type: string; background: unknown }[] = [];
      vi.stubGlobal('Image', class {
        naturalWidth = side;
        naturalHeight = side;
        onload = () => {};
        set src(_: string) {
          queueMicrotask(() => this.onload());
        }
      });
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
        const context = {
          fillStyle: null as unknown,
          fillRect: () => (this.dataset.background = String(context.fillStyle)),
          drawImage: () => (this.dataset.isDrawn = 'yes'),
        };
        return context as unknown as null;
      });
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type = '') {
        expect(this.dataset.isDrawn).toBe('yes');
        drawn.push({ type, background: this.dataset.background });
        done(new Blob(['drawn'], { type: type === 'image/webp' && !canWriteWebp ? 'image/png' : type }));
      });
      return drawn;
    };
    const shrink = async (bytes: Uint8Array, type = 'image/png') => {
      const real = await vi.importActual<typeof import('@/lib/shrinkPicture')>('@/lib/shrinkPicture');
      return real.shrinkPicture(new File([bytes], 'a', { type }));
    };
    const read = async (blob: Blob) => new Uint8Array(await new File([blob], 'x').arrayBuffer());

    it('keeps every byte of a small PNG with nothing written into it', async () => {
      const drawn = setUp();
      const clean = png(chunk('IHDR', 13), chunk('IDAT', 9), chunk('IEND', 0));
      expect(await read(await shrink(clean))).toEqual(clean);
      expect(drawn).toEqual([]);
    });

    it.each(['eXIf', 'iTXt', 'zTXt', 'tEXt'])('draws a small PNG again when it has %s, still as a PNG', async (name) => {
      const drawn = setUp();
      const blob = await shrink(png(chunk('IHDR', 13), chunk(name, 9), chunk('IDAT', 9), chunk('IEND', 0)));
      expect(new TextDecoder().decode(await read(blob))).toBe('drawn');
      expect(blob.type).toBe('image/png');
      expect(drawn).toEqual([{ type: 'image/png', background: undefined }]);
    });

    it('writes WebP, or a JPEG on white where the browser cannot', async () => {
      const photo = new Uint8Array([0xff, 0xd8, 0xff, 1]);
      setUp();
      expect((await shrink(photo, 'image/jpeg')).type).toBe('image/webp');
      vi.restoreAllMocks();
      const drawn = setUp({ canWriteWebp: false });
      expect((await shrink(photo, 'image/jpeg')).type).toBe('image/jpeg');
      expect(drawn).toEqual([{ type: 'image/webp', background: undefined }, { type: 'image/jpeg', background: '#FFFFFF' }]);
    });

    it('refuses an SVG, and a file over 25 MB or 50 million pixels', async () => {
      const drawn = setUp();
      await expect(shrink(new TextEncoder().encode('<svg/>'), 'image/svg+xml')).rejects.toThrow('Không mở được "a" thành hình. Hãy dùng hình PNG, JPEG hoặc WebP.');
      await expect(shrink(new Uint8Array(25 * 1024 * 1024 + 1), 'image/jpeg')).rejects.toThrow('Hình "a" nặng quá 25 MB.');
      setUp({ side: 7072 });
      await expect(shrink(png(), 'image/png')).rejects.toThrow('Hình "a" quá lớn (trên 50 triệu điểm ảnh).');
      expect(drawn).toEqual([]);
    });
  });
});

it('an upload says nothing about saving when there is no answer', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
  await expect(apiClient.uploadPicture(newPicture().file)).rejects.toThrow('Không kết nối được máy chủ. Vui lòng thử lại.');
});
