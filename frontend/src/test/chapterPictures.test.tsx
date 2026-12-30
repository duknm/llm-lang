// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca mô tả có [ ], hình ở tiêu đề bài đọc, hai file trùng tên, file .json quá lớn
// 2026-12-30: tạo file, nhập chương kèm hình từ file zip: đọc zip, vị trí lỗi, tải hình rồi mới gửi các chương

import { readFileSync } from 'node:fs';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readChapterFile } from '@/lib/chapterFile';
import { readChapterUpload, uploadChapterPictures } from '@/lib/chapterPictures';
import type { ChapterUpload } from '@/lib/chapterPictures';
import { PictureError, shrinkPicture } from '@/lib/shrinkPicture';
import { closeApp, openApp } from '@/test/quizEditor';
import type { FakeRequest } from '@/test/fakeApi';
import type { ImportChaptersInput } from '@/types/api';

vi.mock('@/lib/shrinkPicture', async (load) => {
  const real = await load<typeof import('@/lib/shrinkPicture')>();
  // jsdom cannot draw.
  return { ...real, shrinkPicture: vi.fn() };
});

let count = 0;
/** Every one is new: the tab remembers what it has uploaded. */
const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ++count, count >> 8]);
const pic = (name: string, alt = 'hình') => `![${alt}](hinh/${name})`;
const question = (extra: object) => ({ type: 'SingleChoice', prompt: 'x', options: ['a', 'b'], answers: ['a'], ...extra });
const chapters = (lesson: object, ...questions: object[]) => ({
  format: 'llmoon-chapters',
  formatVersion: 1,
  chapters: [{ title: 'Một', lessons: [{ title: 'Bài', ...lesson, ...(questions.length > 0 && { quiz: { passPercent: 80, questions } }) }] }],
});
const zipOf = (data: object, files: Record<string, Uint8Array> = {}, jsonName = 'chuong.json') =>
  zipSync({ [jsonName]: strToU8(JSON.stringify(data)), ...files });
const errorsOf = async (bytes: Uint8Array) => {
  const read = await readChapterUpload(bytes);
  return 'errors' in read ? read.errors : null;
};
const opened = async (bytes: Uint8Array) => {
  const read = await readChapterUpload(bytes);
  if ('errors' in read) throw new Error(read.errors.join('\n'));
  return read;
};

beforeEach(() => void vi.mocked(shrinkPicture).mockReset().mockImplementation(async (file: File) => file));

describe('A zip with chapters and pictures', () => {
  it('reads the sample that authors download', async () => {
    const { input, pictures, unused } = await opened(new Uint8Array(readFileSync('public/chuong-mau.zip')));
    expect(input.chapters[0].lessons[0].quiz!.questions).toHaveLength(2);
    expect([...pictures.keys()]).toEqual(['hinh/tam-giac.png']);
    expect(unused).toEqual([]);
  });

  it('finds pictures in every text that shows them, and says what is there for nothing', async () => {
    const data = chapters(
      { contentMarkdown: `Xem ${pic('1.png')} và ![](https://example.test/x.png)` },
      question({ prompt: pic('2.png'), options: [pic('3 (1).png'), 'b'], answers: [pic('3 (1).png')], explanation: pic('4.png') })
    );
    Object.assign(data.chapters[0].lessons[0].quiz!, { passages: [{ content: pic('5.png') }] });
    const files = Object.fromEntries(['1.png', '2.png', '3 (1).png', '4.png', '5.png', '6.png'].map((name) => [`hinh/${name}`, png()]));
    const { pictures, unused } = await opened(zipOf(data, { ...files, 'ghi-chu.txt': strToU8('x') }));
    expect([...pictures.keys()].sort()).toEqual(['hinh/1.png', 'hinh/2.png', 'hinh/3 (1).png', 'hinh/4.png', 'hinh/5.png']);
    expect(unused).toEqual(['hinh/6.png', 'ghi-chu.txt']);
  });

  it('takes a picture in the title of a passage, and brackets in a description', async () => {
    const alt = 'Đoạn [0, 1]';
    const data = chapters({ contentMarkdown: pic('1.png', alt) }, question({ options: [pic('2.png', alt), 'b'], answers: [pic('2.png', alt)] }));
    Object.assign(data.chapters[0].lessons[0].quiz!, { passages: [{ title: pic('3.png'), content: 'x' }] });
    const { pictures } = await opened(zipOf(data, { 'hinh/1.png': png(), 'hinh/2.png': png(), 'hinh/3.png': png() }));
    expect([...pictures.keys()].sort()).toEqual(['hinh/1.png', 'hinh/2.png', 'hinh/3.png']);
  });

  it('does not lose a picture that is written inside the description of another', async () => {
    const data = chapters({ contentMarkdown: `![a ${pic('1.png')} b](hinh/2.png)` });
    expect(await errorsOf(zipOf(data, { 'hinh/1.png': png(), 'hinh/2.png': png() }))).toEqual([expect.stringMatching(/Có hình viết chưa đúng/)]);
  });

  it.each([
    ['two kinds of slashes', 'hinh/a.png', 'hinh\\a.png', 'hinh/a.png'],
    ['two ways to write an accent', 'hinh/hình.png', 'hinh/hình.png'.normalize('NFD'), 'hinh/hình.png'],
    ['two .json', 'chương.json', 'chương.json'.normalize('NFD'), 'chương.json'],
  ])('refuses %s that end up as one name', async (_, first, second, name) => {
    const bytes = zipOf(chapters({ contentMarkdown: 'x' }), { [first]: png(), [second]: png() });
    expect(await errorsOf(bytes)).toEqual([`File zip có hai file cùng tên "${name}". Hãy chỉ để lại một file rồi nén lại.`]);
  });

  it.each(['![', '[', '![a[', '![a [b] ', '![[a]](', '![a](hinh/'])('is quick with 20,000 characters of %j', async (part) => {
    const bytes = zipOf(chapters({ contentMarkdown: `![${part.repeat(Math.ceil(20_000 / part.length))}` }));
    const start = performance.now();
    await readChapterUpload(bytes);
    expect(performance.now() - start).toBeLessThan(100);
  });

  it('does not mind junk that is there twice', async () => {
    const data = chapters({ contentMarkdown: 'x' });
    expect(await errorsOf(zipOf(data, { 'hinh/.DS_Store': png(), 'hinh\\.DS_Store': png() }))).toBeNull();
  });

  it('names the place of everything that is wrong', async () => {
    const data = chapters(
      { contentMarkdown: pic('thieu.png'), videoUrl: pic('a.png') },
      question({ prompt: pic('A.png') }),
      question({ prompt: '![x](https://example.test/x.png) ![y](Hinh/a.png)', explanation: '![có [ngoặc](hinh/a.png)' }),
      question({ type: 'TypedAnswer', options: [], answers: [pic('a.png')] }),
      question({ prompt: pic('svg.png') })
    );
    expect(await errorsOf(zipOf(data, { 'hinh/a.png': png(), 'hinh/svg.png': strToU8('<svg/>') }))).toEqual([
      expect.stringMatching(/^Chương 1, bài 1: Chỗ này không nhận hình/),
      expect.stringMatching(/^Chương 1, bài 1, câu 2: Quiz chỉ nhận hình trong thư mục hinh .*"https:\/\/example\.test\/x\.png"/),
      expect.stringMatching(/^Chương 1, bài 1, câu 2: Đường dẫn hình phải viết là hinh\/ten-hinh\.png, không phải "Hinh\/a\.png"/),
      expect.stringMatching(/^Chương 1, bài 1, câu 2: Có hình viết chưa đúng/),
      expect.stringMatching(/^Chương 1, bài 1, câu 3: Chỗ này không nhận hình/),
      'Chương 1, bài 1: Không có hình "hinh/thieu.png" trong file zip.',
      'Chương 1, bài 1, câu 1: Không có hình "hinh/A.png", chỉ có "hinh/a.png". Chữ hoa, chữ thường phải giống hệt nhau.',
      'Chương 1, bài 1, câu 4: "hinh/svg.png" không phải hình PNG, JPEG hay WebP.',
    ]);
  });

  it('takes what Windows and macOS put into a zip', async () => {
    const data = chapters({ contentMarkdown: `${pic('hình thang.png')} ${pic('b.png')}` });
    // A Mac: accents taken apart, in UTF-8 that is not marked as such, so fflate reads one letter for each byte.
    const macName = String.fromCharCode(...strToU8('hinh/hình thang.png'.normalize('NFD')));
    const bytes = zipOf(data, {
      [macName]: png(), 'hinh\\b.png': png(), 'hinh/.DS_Store': strToU8('x'), '__MACOSX/hinh/._b.png': strToU8('x'),
      '__MACOSX/._chuong.json': strToU8('x'), 'hinh/Thumbs.db': strToU8('x'),
    });
    const { pictures, unused } = await opened(bytes);
    expect([...pictures.keys()]).toEqual(['hinh/hình thang.png', 'hinh/b.png']);
    expect(unused).toEqual([]);
  });

  it('needs exactly one .json, not in a folder', async () => {
    const data = chapters({});
    expect(await errorsOf(zipOf(data, { 'hai.json': strToU8('{}') }))).toEqual([expect.stringMatching(/có 2 file \.json \(chuong\.json, hai\.json\)/)]);
    expect(await errorsOf(zipOf(data, {}, 'toan/chuong.json'))).toEqual([expect.stringMatching(/thư mục con \("toan\/chuong\.json"\)/)]);
    expect(await errorsOf(zipSync({ 'hinh/a.png': png() }))).toEqual([expect.stringMatching(/chưa có file \.json nào/)]);
  });

  it('refuses what is damaged or too large before it unpacks anything', async () => {
    const good = zipOf(chapters({ contentMarkdown: pic('a.png') }), { 'hinh/a.png': png() });
    expect(await errorsOf(good.slice(0, good.length - 30))).toEqual([expect.stringMatching(/bị hỏng hoặc có mật khẩu/)]);

    const huge = new Uint8Array(51 * 1024 * 1024);
    huge.set(png());
    const bomb = zipOf(chapters({ contentMarkdown: pic('a.png') }), { 'hinh/a.png': huge });
    expect(bomb.length).toBeLessThan(100_000);
    expect(await errorsOf(bomb)).toEqual([expect.stringMatching(/quá lớn: file \.json tối đa 5 MB, tất cả hình tối đa 50 MB/)]);
    const long = zipSync({ 'chuong.json': new Uint8Array(5 * 1024 * 1024 + 1) });
    expect(await errorsOf(long)).toEqual([expect.stringMatching(/quá lớn: file \.json/)]);

    const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`hinh/${i}.png`, png()]));
    expect(await errorsOf(zipOf(chapters({}), many))).toEqual(['Mỗi file zip tối đa 200 hình, file này có 201 hình.']);
  });

  it('reports what is wrong with the chapters like without a zip', async () => {
    const data = chapters({ sai: 1 });
    expect(await errorsOf(zipOf(data))).toEqual(readChapterFile(strToU8(JSON.stringify(data))).errors);
  });
});

describe('A .json without a zip', () => {
  const read = (data: object) => errorsOf(strToU8(JSON.stringify(data)));

  it('cannot have pictures of its own, only those that are on the web already', async () => {
    expect(await read(chapters({}, question({}), question({ prompt: pic('a.png'), explanation: pic('b.png') })))).toEqual([
      expect.stringMatching(/^Chương 1, bài 1, câu 2: Có hình "hinh\/a\.png" nhưng đây là file \.json lẻ/),
    ]);
    const stored = `![x](/images/${'a'.repeat(32)}.png)`;
    expect(await read(chapters({ contentMarkdown: '![](https://example.test/x.png)' }, question({ prompt: stored })))).toBeNull();
  });

  it('is not larger than 5 MB, whatever the file is called', async () => {
    const long = new Uint8Array(5 * 1024 * 1024 + 1).fill(0x20);
    expect(await errorsOf(long)).toEqual(['File quá lớn, tối đa 5 MB.']);
  });

  it('is read exactly as before', async () => {
    const bytes = new Uint8Array(readFileSync('public/chuong-mau.json'));
    expect(await opened(bytes)).toEqual({ input: readChapterFile(bytes).input, pictures: new Map(), unused: [] });
  });
});

describe('Uploading the pictures of a file', () => {
  const store = async (respond: (call: number) => Response | null = () => null) => {
    let calls = 0;
    let running = 0;
    let most = 0;
    const { makePictureName, picturePath, pictureTypeOf } = await import('@/lib/pictureFile');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
      const call = ++calls;
      most = Math.max(most, ++running);
      const bytes = new Uint8Array(await (init!.body as Blob).arrayBuffer());
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return respond(call) ?? Response.json({ path: picturePath(await makePictureName(bytes, pictureTypeOf(bytes)!)) });
    });
    return { calls: () => calls, most: () => most };
  };
  const fileWith = (n: number) => {
    const names = Array.from({ length: n }, (_, i) => `${i}.png`);
    return opened(zipOf(chapters({ contentMarkdown: names.map((name) => pic(name)).join(' ') }), Object.fromEntries(names.map((name) => [`hinh/${name}`, png()]))));
  };
  const run = (file: ChapterUpload, ready = new Map(), progress: string[] = []) => uploadChapterPictures(file, ready, (text) => progress.push(text));
  afterEach(() => vi.restoreAllMocks());

  it('changes the answer exactly like its option, and nothing that is no picture of the zip', async () => {
    await store();
    const same = png();
    const [one, two] = [pic('1.png', 'góc $A$'), pic('2.png')];
    const outside = '![](https://example.test/x.png)';
    const file = await opened(
      zipOf(chapters({ contentMarkdown: `a ${one} ${outside}` }, question({ prompt: `$x$ ${one}`, options: [one, `[b]${two}[/b]`, pic('3.png')], answers: [`[b]${two}[/b]`] })), {
        'hinh/1.png': png(), 'hinh/2.png': same, 'hinh/3.png': same,
      })
    );
    const { contentMarkdown, quiz } = (await run(file)).chapters[0].lessons[0];
    const { prompt, options, answers } = quiz!.questions[0];
    expect(contentMarkdown).toMatch(/^a !\[góc \$A\$\]\(\/images\/[0-9a-f]{32}\.png\) !\[\]\(https:\/\/example\.test\/x\.png\)$/);
    expect(prompt).toMatch(/^\$x\$ !\[góc \$A\$\]\(\/images\//);
    expect(options).toContain(answers[0]);
    expect(answers[0]).toMatch(/^\[b\]!\[hình\]\(\/images\/[0-9a-f]{32}\.png\)\[\/b\]$/);
    // The same content under two names is uploaded once.
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('uploads three at once and counts them', async () => {
    const { calls, most } = await store();
    const progress: string[] = [];
    await run(await fileWith(7), new Map(), progress);
    expect([calls(), most()]).toEqual([7, 3]);
    expect(progress).toContain('Đang chuẩn bị hình 7/7...');
    expect(progress).toContain('Đang tải hình 1/7...');
    expect(progress[progress.length - 1]).toBe('Đang tải hình 7/7...');
  });

  it('stops at the first that fails, and starts there when tried again', async () => {
    const { calls } = await store((call) => (call === 4 ? Response.json({ title: 'Kho hình đang bận.' }, { status: 503 }) : null));
    const file = await fileWith(12);
    const ready = new Map();
    await expect(run(file, ready)).rejects.toThrow(/Chưa nhập gì vào khóa học.*"hinh\/\d+\.png".*Kho hình đang bận/);
    const first = calls();
    expect(first).toBeLessThan(8);
    await run(file, ready);
    // One is sent twice: the one that failed.
    expect(calls()).toBe(13);
    expect(shrinkPicture).toHaveBeenCalledTimes(12);
  });

  it('uploads nothing when one of them cannot be opened', async () => {
    const { calls } = await store();
    vi.mocked(shrinkPicture).mockImplementation(async (file) => {
      if (file.name === 'hinh/1.png') throw new PictureError(`Không mở được "${file.name}" thành hình.`);
      return file;
    });
    const error = await run(await fileWith(3)).catch((failure) => failure);
    expect(error.errors).toEqual({ 'chapters[0].lessons[0].contentMarkdown': ['Không mở được "hinh/1.png" thành hình.'] });
    expect(calls()).toBe(0);
  });
});

describe('The dialog', () => {
  const IMPORT = 'POST /api/manage/courses/c-1/chapters/import';
  const open = async (routes: Record<string, unknown>) => {
    const app = openApp('/manage/courses/c-1', routes);
    fireEvent.click(await screen.findByRole('button', { name: 'Nhập file' }));
    const dialog = within(screen.getByRole('dialog'));
    const choose = (bytes: Uint8Array, name = 'toan.zip') => {
      const file = new File([bytes], name);
      file.arrayBuffer = async () => bytes.slice().buffer as ArrayBuffer;
      fireEvent.change(dialog.getByLabelText(/Chọn file JSON/), { target: { files: [file] } });
    };
    const imports = () => app.calls.filter((c) => c.path.endsWith('/import'));
    return { ...app, dialog, choose, imports };
  };
  afterEach(() => {
    vi.restoreAllMocks();
    closeApp();
  });

  it('sends the chapters in one request, only after every picture is on the web', async () => {
    const bytes = png();
    const { makePictureName, picturePath } = await import('@/lib/pictureFile');
    const path = picturePath(await makePictureName(bytes, 'png'));
    const { routes, calls, dialog, choose, imports } = await open({
      'POST /images': () => new Response(JSON.stringify({ title: 'Kho hình đang bận.' }), { status: 503 }),
      [IMPORT]: { chapters: 1, lessons: 1, words: 0, questions: 0 },
    });
    choose(zipOf(chapters({ contentMarkdown: pic('a.png') }), { 'hinh/a.png': bytes, 'hinh/thua.png': png() }));
    expect(await dialog.findByText('File có 1 chương, 1 bài, 0 từ, 0 câu hỏi, 1 hình.')).toBeInTheDocument();
    expect(dialog.getByText(/1 file trong zip không được nhắc tới.*hinh\/thua\.png/)).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/images')).toBe(false);

    fireEvent.click(dialog.getByRole('button', { name: 'Nhập vào khóa học' }));
    expect(await dialog.findByText(/Chưa nhập gì vào khóa học.*Kho hình đang bận/)).toBeInTheDocument();
    expect(imports()).toEqual([]);

    routes['POST /images'] = (_: FakeRequest) => ({ path });
    fireEvent.click(dialog.getByRole('button', { name: 'Nhập vào khóa học' }));
    expect(await screen.findByText(/Đã nhập 1 chương/)).toBeInTheDocument();
    expect(imports()).toHaveLength(1);
    expect((imports()[0].body as ImportChaptersInput).chapters[0].lessons[0].contentMarkdown).toBe(`![hình](${path})`);
  });

  it('a lost answer to an upload does not look like chapters that may be there', async () => {
    const { dialog, choose } = await open({ 'POST /images': () => Promise.reject(new TypeError('offline')) });
    choose(zipOf(chapters({ contentMarkdown: pic('a.png') }), { 'hinh/a.png': png() }));
    await dialog.findByText(/1 hình\./);
    fireEvent.click(dialog.getByRole('button', { name: 'Nhập vào khóa học' }));
    expect(await dialog.findByText(/Chưa nhập gì vào khóa học.*Không kết nối được máy chủ/)).toBeInTheDocument();
    expect(dialog.queryByText(/bạn có thể nhập lại|Đang tải lại danh sách/)).toBeNull();
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Nhập vào khóa học' })).toBeEnabled());
  });

  it('takes a zip of up to 20 MB', async () => {
    const { dialog, choose } = await open({});
    choose(new Uint8Array(20 * 1024 * 1024 + 1));
    expect(await dialog.findByText('File quá lớn, tối đa 20 MB.')).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Tải file mẫu có hình' })).toHaveAttribute('href', '/chuong-mau.zip');
  });
});
