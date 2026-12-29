// LỊCH SỬ THAY ĐỔI
// 2026-12-29: xóa câu đã có nội dung thì đồng ý ở hộp hỏi
// 2026-12-29: trình soạn quiz là một trang, mỗi lần mở một câu; lưu câu thiếu đáp án thì tự kiểm tra và mở câu đó
// 2026-12-29: trình soạn quiz cần router vì có hỏi trước khi rời trang
// 2026-12-29: đổi chỗ một câu có lỗi với một câu không lỗi; nút "Câu N" tới phần tử có tên; hai ghi chú giống nhau
// 2026-12-29: tạo file

import { readFileSync } from 'fs';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeApp, openedRow, openQuizEditor, openRow, prompts, QUIZ_API, row, typedQuestion as question } from '@/test/quizEditor';
import { xlsx } from '@/test/xlsx';
import type { ManageQuiz } from '@/types/api';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

/** A Word file with one paragraph per line. */
function word(name: string, ...lines: string[]): File {
  const body = lines.map((line) => `<w:p><w:r><w:t xml:space="preserve">${line}</w:t></w:r></w:p>`).join('');
  return new File([zipSync({ 'word/document.xml': strToU8(`<w:document ${W}><w:body>${body}</w:body></w:document>`) })], name);
}
const sample = (name: string) => new File([readFileSync(`public/${name}`)], name);

const ABCD = 'A. go  B. goes  C. going  D. gone';
/** Questions 1 and 2 have no answer, 3 names an option that does not exist, 4 is fine. */
const incomplete = word(
  'de.docx', 'Câu 1. one', ABCD, 'Câu 2. two', ABCD, 'Câu 3. three', ABCD, 'Đáp án: G', 'Câu 4. four', ABCD, 'Đáp án: C'
);

const saved: ManageQuiz = {
  version: 3,
  passPercent: 80,
  timeLimitMinutes: null,
  passages: [{ id: 'p-1', title: 'First', content: 'Text 1', source: null }],
  questions: [question('q-1', null), question('q-2', 'p-1')],
};

beforeEach(() => void vi.spyOn(Element.prototype, 'scrollIntoView'));
afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('@/lib/examFile');
  vi.resetModules();
  closeApp();
});

async function openEditor(quiz: ManageQuiz | null = null) {
  const { puts } = await openQuizEditor(quiz, { [`PUT ${QUIZ_API}`]: saved });
  openRow('Thông tin chung');
  const actor = userEvent.setup();
  await actor.click(await screen.findByRole('button', { name: 'Nhập từ Word, Excel' }));
  return {
    actor,
    puts,
    choose: (file: File) => actor.upload(screen.getByLabelText(/Chọn file đề/), file),
    click: (name: string | RegExp) => actor.click(screen.getByRole('button', { name })),
  };
}
const panel = () => within(screen.getByRole('region', { name: 'Nhập từ Word, Excel' }));
/** Also while another item is open. */
const review = () => screen.getByRole('region', { name: 'Câu cần xem lại', hidden: true });
const importButton = () => screen.findByRole('button', { name: /^Đưa \d+ câu/ });
const pendingWarning = /còn file chưa đưa vào bản nháp/;

describe('Importing an exam into the quiz editor', () => {
  it('shows what was read, and adds it to an empty quiz', async () => {
    const editor = await openEditor();
    await editor.choose(sample('de-mau.docx'));
    expect(await panel().findByText('Đọc được 14 câu · 2 bài đọc · 0 câu cần xem lại')).toBeInTheDocument();
    expect(panel().getByText('Phần không dùng (5)')).toBeInTheDocument();
    expect(panel().getAllByText(/^Câu dẫn, không đưa vào: Read the following passage/)).toHaveLength(2);
    const [first] = panel().getAllByText(/^Đáp án:/);
    expect(first).toHaveTextContent('Đáp án: B. bread (theo bảng đáp án)');
    expect(within(first).getByText('ea').tagName).toBe('U');
    expect(panel().getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/de-mau.docx', '/de-mau.xlsx']);

    await editor.click('Đưa 14 câu vào bản nháp');
    expect(review()).toHaveFocus();
    expect(review()).toHaveTextContent('Đã thêm 14 câu vào cuối bản nháp.');
    expect(review()).toHaveTextContent('Không còn câu nào cần xem lại.');
    // The blank question of a new quiz has gone.
    expect(prompts()).toHaveLength(14);

    await editor.click('Lưu quiz');
    expect(await screen.findByText('Đã lưu quiz.')).toBeInTheDocument();
    const [{ questions, passages }] = editor.puts();
    expect(passages!.map((p) => Object.keys(p))).toEqual([['title', 'content', 'source'], ['title', 'content', 'source']]);
    expect(questions.map((q) => q.passageIndex)).toEqual([null, null, null, null, null, null, 0, 0, 0, 1, 1, 1, null, null]);
    expect(questions[0]).toMatchObject({ options: ['s[u]ea[/u]t', 'br[u]ea[/u]d', 'm[u]ea[/u]t', 't[u]ea[/u]m'], answers: ['br[u]ea[/u]d'] });
    expect(questions[12]).toMatchObject({ type: 'TypedAnswer', options: [], answers: ['have lived', '’ve lived'] });
  });

  it('keeps the questions and passages that are there', async () => {
    const editor = await openEditor(saved);
    await editor.choose(sample('de-mau.xlsx'));
    await editor.actor.click(await importButton());
    expect(prompts().slice(0, 2)).toEqual(['q-1', 'q-2']);

    await editor.click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
    const [{ version, questions, passages }] = editor.puts();
    expect(version).toBe(3);
    expect(passages!.map((p) => [p.id, p.title])).toEqual([['p-1', 'First'], [undefined, "Lan's garden"]]);
    expect(questions.map((q) => `${q.id ?? 'new'}:${q.passageIndex}`)).toEqual([
      'q-1:null', 'q-2:0', 'new:null', 'new:null', 'new:null', 'new:null', 'new:1', 'new:1', 'new:null', 'new:null',
    ]);
  });

  it('leaves the draft alone when the file is dropped', async () => {
    const editor = await openEditor(saved);
    await editor.choose(incomplete);
    await importButton();
    await editor.click('Bỏ file này');
    expect(panel().queryByText(/Đọc được/)).not.toBeInTheDocument();
    expect(prompts()).toEqual(['q-1', 'q-2']);
    await editor.click('Lưu quiz');
    await waitFor(() => expect(editor.puts()[0].questions.map((q) => q.id)).toEqual(['q-1', 'q-2']));
  });

  it('groups what has to be checked, and shows questions that cannot be read as text', async () => {
    const editor = await openEditor();
    await editor.choose(word('de.docx', 'Câu 1. one', ABCD, 'Câu 2. two', 'A. only', 'Câu 3. three', ABCD));
    await importButton();
    expect(panel().getByText(/câu chưa có đáp án: /)).toHaveTextContent('2 câu chưa có đáp án: Câu 1, Câu 3');
    expect(panel().getByText('1 câu không đọc được nên không đưa vào. Hãy chép tay từ chữ gốc:')).toBeInTheDocument();
    expect(panel().getByText(/two\s+A\. only/)).toBeInTheDocument();
    expect(await importButton()).toHaveTextContent('Đưa 2 câu vào bản nháp (2 câu chưa có đáp án)');
  });
});

it('shows two notes with the same text', async () => {
    const error = vi.spyOn(console, 'error');
    vi.doMock('@/lib/examFile', () => ({
      openExamFile: async () => ({
        sheets: ['S'],
        read: () => ({ questions: [], passages: [], unreadable: [], unused: [], notes: ['Giống nhau.', 'Giống nhau.'], problem: null }),
      }),
    }));
    const editor = await openEditor();
    await editor.choose(incomplete);
    expect(await panel().findAllByText('Giống nhau.')).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
});

describe('What is left to check after importing', () => {
  const entries = () => within(review()).queryAllByRole('listitem', { hidden: true }).map((item) => item.textContent);

  it('follows the questions, and goes away when they are answered, checked or deleted', async () => {
    const editor = await openEditor(saved);
    await editor.choose(incomplete);
    await editor.actor.click(await importButton());
    expect(entries()).toEqual(['3 câu chưa có đáp án:Câu 3Câu 4Câu 5', 'Đáp án ghi trong file không có trong các lựa chọn của câu.Câu 5Đã xem']);

    // Question 6 has nothing to check: only the list of a question that moves may change.
    openRow('Câu 5');
    await editor.click('Đưa câu 5 xuống');
    expect(entries()).toEqual(['3 câu chưa có đáp án:Câu 3Câu 4Câu 6', 'Đáp án ghi trong file không có trong các lựa chọn của câu.Câu 6Đã xem']);
    await editor.click('Đưa câu 6 lên');
    expect(entries()[0]).toBe('3 câu chưa có đáp án:Câu 3Câu 4Câu 5');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    openRow('Câu 1');
    await editor.click('Xóa câu 1');
    expect(entries()[0]).toBe('3 câu chưa có đáp án:Câu 2Câu 3Câu 4');

    openRow('Thông tin chung');
    await editor.actor.click(within(review()).getAllByRole('button', { name: 'Câu 3' })[0]);
    expect(openedRow()).toMatch(/^Câu 3/);
    expect(screen.getByRole('heading', { name: 'Câu 3' })).toHaveFocus();
    await editor.actor.click(screen.getByRole('radio', { name: 'Câu 3: lựa chọn 2 là đáp án đúng' }));
    expect(entries()[0]).toBe('2 câu chưa có đáp án:Câu 2Câu 4');

    openRow('Thông tin chung');
    await editor.click(/^Đã xem/);
    expect(entries()).toEqual(['2 câu chưa có đáp án:Câu 2Câu 4']);
    expect(review()).toHaveFocus();
    openRow('Câu 4');
    await editor.click('Xóa câu 4');
    openRow('Câu 2');
    await editor.click('Xóa câu 2');
    expect(review()).toHaveTextContent('Không còn câu nào cần xem lại.');
  });

  it('does not let a question without an answer be saved', async () => {
    const editor = await openEditor();
    await editor.choose(incomplete);
    await editor.actor.click(await importButton());
    openRow('Câu 1');
    await editor.actor.click(screen.getByRole('radio', { name: 'Câu 1: lựa chọn 2 là đáp án đúng' }));
    openRow('Câu 4');
    await editor.click('Lưu quiz');
    expect(editor.puts()).toEqual([]);
    // The first one that lacks an answer, not the one that was open.
    expect(openedRow()).toMatch(/^Câu 2/);
    const radio = screen.getByRole('radio', { name: 'Câu 2: lựa chọn 1 là đáp án đúng' });
    expect(radio).toHaveFocus();
    expect(radio).toBeInvalid();
    expect([1, 2, 3, 4].map((n) => /Cần sửa/.test(row(`Câu ${n}`).textContent!))).toEqual([false, true, true, false]);
  });

  it('keeps the list of an earlier import', async () => {
    const editor = await openEditor();
    await editor.choose(word('a.docx', 'Câu 1. a', ABCD));
    await editor.actor.click(await importButton());
    await editor.choose(word('b.docx', 'Câu 1. b', ABCD));
    await editor.actor.click(await importButton());
    expect(entries()).toEqual(['2 câu chưa có đáp án:Câu 1Câu 2']);
    expect(review()).toHaveFocus();
  });
});

describe('Files that cannot be put into the quiz', () => {
  const many = (count: number) => word('nhieu.docx', ...Array.from({ length: count }, (_, i) => [`Câu ${i + 1}. q`, ABCD]).flat());

  it('says how much room is missing, and adds nothing', async () => {
    const editor = await openEditor(saved);
    await editor.choose(many(99));
    expect(await importButton()).toBeDisabled();
    expect(panel().getByText(/Quiz còn chỗ cho 98 câu, thiếu chỗ cho 1 câu/)).toBeInTheDocument();
    await editor.choose(many(98));
    await waitFor(async () => expect(await importButton()).toBeEnabled());
  });

  it('counts the passages too', async () => {
    const passages = Array.from({ length: 19 }, (_, i) => ({ id: `p-${i}`, title: null, content: 'x', source: null }));
    const editor = await openEditor({ ...saved, passages });
    await editor.choose(sample('de-mau.docx'));
    expect(await importButton()).toBeDisabled();
    expect(panel().getByText('Quiz còn chỗ cho 1 bài đọc, thiếu chỗ cho 1 bài đọc.')).toBeInTheDocument();
  });

  it('refuses more than 100 questions', async () => {
    const editor = await openEditor();
    await editor.choose(many(101));
    expect(await importButton()).toBeDisabled();
    expect(panel().getByText(/File có 101 câu, mỗi quiz tối đa 100 câu/)).toBeInTheDocument();
  });

  it('refuses passages when the API is too old to keep them', async () => {
    const { passages: _, timeLimitMinutes: __, ...old } = saved;
    const editor = await openEditor(old);
    await editor.choose(sample('de-mau.docx'));
    expect(await importButton()).toBeDisabled();
    expect(panel().getByText(/máy chủ còn chạy bản cũ nên chưa lưu được bài đọc/)).toBeInTheDocument();
  });

  it.each([
    ['empty', new File([], 'a.docx'), 'a.docx: File này trống.'],
    ['another kind', new File(['hello'], 'b.docx'), 'b.docx: Đây không phải file Word (.docx) hay Excel (.xlsx).'],
    ['old or with a password', new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'c.docx'), /^c\.docx: .*có đặt mật khẩu/],
    ['too large', new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'd.docx'), 'd.docx: File quá lớn, tối đa 10 MB.'],
  ])('says why a file is refused, and keeps the one before: %s', async (_, file, message) => {
    const editor = await openEditor();
    await editor.choose(incomplete);
    await importButton();
    await editor.choose(file);
    expect(await panel().findByRole('alert')).toHaveTextContent(message);
    expect(panel().getByText('File: de.docx')).toBeInTheDocument();
    expect(await importButton()).toBeEnabled();
  });

  it('lets the author choose the sheet, also after one that cannot be read', async () => {
    const header = ['Câu hỏi', 'A', 'B', 'Đáp án'];
    const file = xlsx([
      { name: 'Trống', rows: [header] },
      { name: 'Đề 2', rows: [header, ['q2', 'x', 'y', 'B']] },
    ]);
    const editor = await openEditor();
    await editor.choose(new File([file], 'de.xlsx'));
    expect(await panel().findByRole('alert')).toHaveTextContent(/^Trang "Trống": Không tìm thấy câu hỏi/);
    await editor.actor.selectOptions(panel().getByRole('combobox', { name: 'Trang tính' }), 'Đề 2');
    expect(panel().queryByRole('alert')).not.toBeInTheDocument();
    await editor.actor.click(await importButton());
    expect(prompts()).toEqual(['q2']);
  });
});

describe('While a file is not in the quiz yet', () => {
  it('stays while other questions are edited, and leaving says that it will be lost', async () => {
    const editor = await openEditor(saved);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const leave = () =>
      editor.actor.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Khóa học' }));
    await editor.choose(incomplete);
    await importButton();
    openRow('Câu 2');
    await leave();
    expect(confirm.mock.lastCall?.[0]).toBe('File Word, Excel đang mở chưa đưa vào quiz, rời trang là mất. Vẫn rời đi?');
    await editor.actor.type(screen.getByLabelText('Câu hỏi'), '!');
    await leave();
    expect(confirm.mock.lastCall?.[0]).toMatch(/Bản nháp được giữ trên máy này.*File Word, Excel chưa đưa vào bản nháp thì không giữ được/);
    expect(confirm).toHaveBeenCalledTimes(2);

    await editor.click('Lưu quiz');
    expect(openedRow()).toBe('Thông tin chung');
    await editor.actor.click(await importButton());
    expect(prompts()).toEqual(['q-1', 'q-2!', 'one Xem lại', 'two Xem lại', 'three Xem lại', 'four']);
  });

  it('does not save', async () => {
    const editor = await openEditor(saved);
    await editor.choose(incomplete);
    await importButton();
    await editor.click('Lưu quiz');
    expect(screen.getByText(pendingWarning)).toBeInTheDocument();
    expect(editor.puts()).toEqual([]);

    await editor.click('Bỏ file này');
    expect(screen.queryByText(pendingWarning)).not.toBeInTheDocument();
    await editor.click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
  });

  it('does not save while the file is being read, and can stop reading', async () => {
    const editor = await openEditor(saved);
    const slow = new File([], 'slow.docx');
    let finish = (_: ArrayBuffer) => {};
    slow.arrayBuffer = () => new Promise((resolve) => (finish = resolve));
    await editor.choose(slow);
    expect(await panel().findByText('Đang đọc slow.docx...')).toBeInTheDocument();
    await editor.click('Lưu quiz');
    expect(screen.getByText(pendingWarning)).toBeInTheDocument();
    expect(editor.puts()).toEqual([]);

    await editor.click('Bỏ file này');
    await act(async () => finish(await incomplete.arrayBuffer()));
    expect(panel().queryByText(/Đọc được/)).not.toBeInTheDocument();
  });

  it('uses the file chosen last, also when the first one is read later', async () => {
    const editor = await openEditor();
    const slow = new File([], 'slow.docx');
    let finish = (_: ArrayBuffer) => {};
    slow.arrayBuffer = vi.fn(() => new Promise<ArrayBuffer>((resolve) => (finish = resolve)));
    await editor.choose(slow);
    await waitFor(() => expect(slow.arrayBuffer).toHaveBeenCalled());
    await editor.choose(incomplete);
    await importButton();
    const old = await word('old.docx', 'Câu 1. old', ABCD).arrayBuffer();
    await act(async () => finish(old));
    expect(panel().getByText('File: de.docx')).toBeInTheDocument();
    expect(panel().getByText(/^Đọc được 4 câu/)).toBeInTheDocument();
  });

  it('keeps the draft when the reader cannot be downloaded', async () => {
    vi.doMock('@/lib/examFile', () => {
      throw new Error('Failed to fetch dynamically imported module');
    });
    vi.resetModules();
    const editor = await openEditor(saved);
    await editor.choose(incomplete);
    expect(await panel().findByRole('alert')).toHaveTextContent(/^de\.docx: Không tải được phần đọc file\. .*lưu quiz trước, rồi tải lại trang/);
    expect(prompts()).toEqual(['q-1', 'q-2']);
    await editor.click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
  });
});
