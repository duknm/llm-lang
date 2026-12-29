// LỊCH SỬ THAY ĐỔI
// 2026-12-29: hỏi trước khi xóa câu đã có nội dung
// 2026-12-29: tạo file, trang soạn quiz: kiểm tra cả quiz khi lưu, lỗi của API theo câu, bản nháp, khóa khi đang lưu, focus

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { quizFormDraftKey } from '@/lib/authorDraft';
import { readQuizFormDraft } from '@/lib/quizForm';
import {
  closeApp, LESSON_URL, openApp, openedRow, openQuizEditor, openRow, prompts, QUIZ_API, QUIZ_URL, row, rows, typedQuestion, where,
} from '@/test/quizEditor';
import type { ManageQuiz } from '@/types/api';

const PUT = `PUT ${QUIZ_API}`;
const DELETE = `DELETE ${QUIZ_API}`;
const KEY = quizFormDraftKey('u-1', 'l-1');
const saved: ManageQuiz = {
  version: 3, passPercent: 80, timeLimitMinutes: null,
  passages: [{ id: 'p-1', title: 'First', content: 'Text 1', source: null }],
  questions: [typedQuestion('q-1', null), typedQuestion('q-2', 'p-1'), typedQuestion('q-3', 'p-1'), typedQuestion('q-4', null)],
};
const problem = (status: number, body: object) => () => new Response(JSON.stringify(body), { status });
const conflict = problem(409, { detail: 'Quiz vừa được sửa ở nơi khác.' });

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
/** By its name, which must not have the message about an error in it. */
const field = (name: string | RegExp) => {
  const found = [...screen.queryAllByRole('textbox', { name }), ...screen.queryAllByRole('spinbutton', { name })];
  expect(found).toHaveLength(1);
  return found[0];
};
const type = (name: string | RegExp, value: string) => fireEvent.change(field(name), { target: { value } });
const hidePage = () => act(() => void window.dispatchEvent(new Event('pagehide')));
const readDraft = () => readQuizFormDraft('u-1', 'l-1');
const pause = (ms = 40) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const leaveByMenu = () =>
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('link', { name: 'Khóa học' }));
const confirm = vi.fn<(question?: string) => boolean>();
/** Opens a question and changes its text. */
const edit = (name: string, value: string) => {
  openRow(name);
  type('Câu hỏi', value);
};

beforeEach(() => {
  confirm.mockReset().mockReturnValue(false);
  vi.spyOn(window, 'confirm').mockImplementation(confirm);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  closeApp();
});

describe('Saving the whole quiz while one question is open', () => {
  it('opens the first thing that is wrong, marks all of them, and leads to each', async () => {
    const editor = await openQuizEditor(saved, { [PUT]: saved });
    edit('Câu 2', '  ');
    openRow('Câu 4');
    type(/^Đáp án được chấp nhận/, '');
    openRow('Thông tin chung');
    click('Lưu quiz');

    expect(editor.puts()).toEqual([]);
    expect(openedRow()).toMatch(/^Câu 2/);
    expect(field('Câu hỏi')).toHaveFocus();
    expect(field('Câu hỏi')).toBeInvalid();
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu: còn 2 chỗ cần sửa.Câu 2: Chưa có câu hỏi.Câu 4: Chưa có đáp án.');
    expect(rows().filter((text) => text.endsWith('Cần sửa')).map((text) => text.slice(0, 5))).toEqual(['Câu 2', 'Câu 4']);

    click('Câu 4: Chưa có đáp án.');
    expect(openedRow()).toMatch(/^Câu 4/);
    expect(field(/^Đáp án được chấp nhận/)).toHaveFocus();
    // A new gap is not pointed out before the next try to save.
    type('Câu hỏi', '');
    type(/^Đáp án được chấp nhận/, 'y');
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu: còn 1 chỗ cần sửa.Câu 2: Chưa có câu hỏi.');
    type('Câu hỏi', 'q-4');
    edit('Câu 2', 'q-2');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
  });

  it.each([
    ['Ngưỡng đạt (%)', '101', 'Ngưỡng đạt phải là số nguyên từ 1 đến 100.'],
    ['Ngưỡng đạt (%)', '', 'Ngưỡng đạt phải là số nguyên từ 1 đến 100.'],
    ['Giới hạn thời gian (phút)', '1.5', 'Giới hạn thời gian phải là số nguyên từ 1 đến 300 phút, hoặc để trống.'],
  ])('checks the settings too: %s "%s"', async (label, value, message) => {
    const editor = await openQuizEditor(saved);
    openRow('Thông tin chung');
    type(label, value);
    openRow('Câu 1');
    click('Lưu quiz');
    expect(editor.puts()).toEqual([]);
    expect(openedRow()).toBe('Thông tin chung Cần sửa');
    expect(field(label)).toHaveFocus();
    expect(field(label)).toHaveAccessibleDescription(message);
  });

  it('does not save a passage without a question', async () => {
    const editor = await openQuizEditor(saved);
    click('Thêm bài đọc');
    type('Nội dung bài đọc', 'New');
    openRow('Câu 1');
    click('Lưu quiz');
    expect(editor.puts()).toEqual([]);
    expect(openedRow()).toMatch(/^Bài đọc 2/);
    expect(button('Thêm câu vào bài đọc này')).toHaveFocus();
  });

  it('leads from an error of the API to its question, also after that one was moved or deleted', async () => {
    await openQuizEditor(saved, {
      [PUT]: problem(400, { errors: { 'Questions[3].Prompt': ['Câu này sai.'], 'passages[0].Content': ['Quá dài.'], version: ['Lỗi chung.'] } }),
    });
    edit('Câu 1', 'changed');
    click('Lưu quiz');
    await screen.findByRole('button', { name: 'Câu 4: Câu này sai.' });
    expect(row('Bài đọc 1')).toHaveTextContent('Cần sửa');
    expect(screen.getByText('Lỗi chung.').closest('button')).toBeNull();

    openRow('Câu 4');
    click('Đưa câu 4 lên');
    openRow('Câu 1');
    click('Câu 2: Câu này sai.');
    expect(field('Câu hỏi')).toHaveValue('q-4');
    expect(screen.getByRole('heading', { name: 'Câu 2' })).toHaveFocus();

    confirm.mockReturnValue(true);
    click('Xóa câu 2');
    expect(screen.queryByRole('button', { name: /Câu này sai/ })).not.toBeInTheDocument();
    expect(screen.getByText('Câu này sai.')).toBeInTheDocument();
  });
});

describe('Focus and place while questions come and go', () => {
  it('adding goes to the new question, deleting to the next one, and moving stays on the button', async () => {
    await openQuizEditor(saved);
    openRow('Bài đọc 1');
    click('Thêm câu vào bài đọc này');
    expect(prompts()).toEqual(['q-1', 'q-2', 'q-3', '', 'q-4']);
    expect(openedRow()).toMatch(/^Câu 4/);
    expect(field('Câu hỏi')).toHaveFocus();

    click('Xóa câu 4');
    expect(screen.getByRole('heading', { name: 'Câu 4' })).toHaveFocus();
    expect(field('Câu hỏi')).toHaveValue('q-4');

    openRow('Câu 3');
    click('Đưa câu 3 lên');
    // It cannot go higher inside its passage.
    expect(screen.getByRole('heading', { name: 'Câu 2' })).toHaveFocus();
    openRow('Câu 1');
    click('Đưa câu 1 xuống');
    expect(button('Đưa câu 3 xuống')).toHaveFocus();
    expect(prompts()).toEqual(['q-3', 'q-2', 'q-1', 'q-4']);

    openRow('Câu 4');
    confirm.mockReturnValue(true);
    click('Xóa câu 4');
    expect(screen.getByRole('heading', { name: 'Câu 3' })).toHaveFocus();
  });

  it('asks before it deletes a question with something in it, and not for an empty one', async () => {
    await openQuizEditor(saved);
    openRow('Câu 3');
    click('Xóa câu 3');
    expect(confirm.mock.calls).toEqual([['Xóa câu 3? Nội dung đã soạn của câu này sẽ mất.']]);
    expect(prompts()).toEqual(['q-1', 'q-2', 'q-3', 'q-4']);
    expect(openedRow()).toMatch(/^Câu 3/);
    confirm.mockReturnValue(true);
    click('Xóa câu 3');
    expect(prompts()).toEqual(['q-1', 'q-2', 'q-4']);

    confirm.mockClear().mockReturnValue(false);
    openRow('Bài đọc 1');
    click('Thêm câu vào bài đọc này');
    click('Xóa câu 3');
    expect(confirm).not.toHaveBeenCalled();
    expect(prompts()).toEqual(['q-1', 'q-2', 'q-4']);

    // What was typed for the other type is still there, only not on screen.
    click('Thêm câu hỏi');
    type('Câu 4: lựa chọn 1', 'x');
    fireEvent.change(screen.getByRole('combobox', { name: 'Loại câu 4' }), { target: { value: 'TypedAnswer' } });
    click('Xóa câu 4');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(prompts()).toHaveLength(4);
  });

  it.each([
    ['saving', 'Lưu quiz'],
    ['Cancel', 'Hủy'],
  ])('gives the focus back to the button that opened it after %s', async (_, button) => {
    await openQuizEditor(saved, { [PUT]: saved });
    screen.getByRole('button', { name: button }).focus();
    click(button);
    const link = await screen.findByRole('link', { name: 'Sửa quiz' });
    await waitFor(() => expect(link).toHaveFocus());
  });

  it('shows no option of a new question as chosen', async () => {
    await openQuizEditor(saved);
    click('Thêm câu hỏi');
    const options = within(screen.getByRole('region', { name: 'Xem trước' })).getAllByRole('radio');
    expect(options.length).toBeGreaterThan(1);
    options.forEach((option) => expect(option).not.toBeChecked());
  });

  it('goes on with "Mục sau" and shows the open question as the learner will see it', async () => {
    await openQuizEditor(saved);
    const preview = () => within(screen.getByRole('region', { name: 'Xem trước' }));
    expect(openedRow()).toMatch(/^Câu 1/);
    click('Mục sau');
    expect(openedRow()).toMatch(/^Bài đọc 1/);
    click('Mục sau');
    expect(openedRow()).toMatch(/^Câu 2/);
    type('Câu hỏi', 'The [u]ch[/u]air');
    expect(preview().getByText('ch').tagName).toBe('U');
    expect(preview().getByText('Text 1')).toBeInTheDocument();
    click('Mục trước');
    click('Mục trước');
    click('Mục trước');
    expect(openedRow()).toBe('Thông tin chung');
    expect(button('Mục trước')).toHaveAttribute('aria-disabled', 'true');
    click('Mục trước');
    expect(openedRow()).toBe('Thông tin chung');
  });
});

describe('The draft of a quiz', () => {
  it('is kept when the page is left, after saying so, and can be taken up again', async () => {
    const editor = await openQuizEditor(saved, { [PUT]: saved });
    edit('Câu 2', 'Đang sửa');
    leaveByMenu();
    expect(confirm.mock.lastCall?.[0]).toBe('Quiz chưa lưu. Bản nháp được giữ trên máy này, mở lại quiz để soạn tiếp. Rời đi?');
    expect(where()).toBe(QUIZ_URL);
    expect(field('Câu hỏi')).toHaveValue('Đang sửa');

    confirm.mockReturnValue(true);
    leaveByMenu();
    await waitFor(() => expect(where()).not.toBe(QUIZ_URL));
    act(() => window.history.back());
    expect(await screen.findByText(/có bản nháp chưa lưu trên máy này.*gồm 4 câu/)).toBeInTheDocument();
    click('Soạn tiếp');
    expect(prompts()).toEqual(['q-1', 'Đang sửa', 'q-3', 'q-4']);
    click('Lưu quiz');
    expect(await screen.findByText('Đã lưu quiz.')).toBeInTheDocument();
    expect(where()).toBe(LESSON_URL);
    expect(editor.puts()[0]).toMatchObject({ version: 3, questions: [{ id: 'q-1' }, { id: 'q-2', prompt: 'Đang sửa' }, {}, {}] });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('is not written by looking around, and goes when everything is as before', async () => {
    await openQuizEditor(saved);
    openRow('Câu 3');
    hidePage();
    expect(localStorage.getItem(KEY)).toBeNull();
    type('Câu hỏi', 'x');
    hidePage();
    expect(readDraft()?.content.questions[2].prompt).toBe('x');
    type('Câu hỏi', 'q-3');
    hidePage();
    expect(localStorage.getItem(KEY)).toBeNull();
    leaveByMenu();
    expect(confirm).not.toHaveBeenCalled();
  });

  /** Leaves a draft behind that started from version 3. */
  const leaveDraft = async () => {
    const app = await openQuizEditor(saved, { [PUT]: { ...saved, version: 5 } });
    edit('Câu 2', 'Đang sửa');
    confirm.mockReturnValue(true);
    leaveByMenu();
    await waitFor(() => expect(where()).not.toBe(QUIZ_URL));
    return app;
  };
  const comeBack = () => act(() => window.history.back());

  it.each([
    ['changed', () => ({ ...saved, version: 4 }), /Quiz đã được sửa ở nơi khác/],
    // Deleted and made again: the version starts from 1 once more.
    ['made anew', () => ({ ...saved, questions: saved.questions.map((q) => ({ ...q, id: `${q.id}-new` })) }), /Quiz đã được sửa ở nơi khác/],
    ['deleted', () => null, /Quiz đã bị xóa ở nơi khác/],
  ])('can only be read when the quiz was %s in the meantime', async (_, now, message) => {
    const app = await leaveDraft();
    app.routes[`GET ${QUIZ_API}`] = now();
    comeBack();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Soạn tiếp' })).not.toBeInTheDocument();
    click('Xem bản nháp');
    openRow('Câu 2');
    expect(field('Câu hỏi')).toHaveValue('Đang sửa');
    expect(button('Lưu quiz')).toBeDisabled();
    expect(screen.getByText(/Bản nháp này soạn từ bản cũ của quiz nên không lưu được/)).toBeInTheDocument();
    // Written again it still belongs to the old one.
    type('Câu hỏi', 'Đang sửa nữa');
    hidePage();
    expect(readDraft()?.base.version).toBe(3);
    expect(app.puts()).toEqual([]);
  });

  it('"Bỏ" removes it and starts from the server, "Để sau" keeps it', async () => {
    await leaveDraft();
    comeBack();
    fireEvent.click(await screen.findByRole('button', { name: 'Để sau' }));
    await waitFor(() => expect(where()).toBe(LESSON_URL));
    expect(readDraft()).not.toBeNull();

    fireEvent.click(await screen.findByRole('link', { name: 'Sửa quiz' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ' }));
    expect(prompts()).toEqual(['q-1', 'q-2', 'q-3', 'q-4']);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('is forgotten without a question when it was saved after all', async () => {
    const app = await leaveDraft();
    app.routes[`GET ${QUIZ_API}`] = {
      ...saved, version: 4, questions: saved.questions.map((q) => (q.id === 'q-2' ? { ...q, prompt: 'Đang sửa' } : q)),
    };
    comeBack();
    await screen.findByRole('button', { name: 'Lưu quiz' });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('that is broken, or of someone else, is left out', async () => {
    localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), owner: 'x', base: { version: 3, questionIds: [] }, content: { questions: [{}] } }));
    localStorage.setItem(quizFormDraftKey('u-2', 'l-1'), JSON.stringify({ savedAt: Date.now() }));
    await openQuizEditor(saved);
    expect(prompts()).toHaveLength(4);
    expect(localStorage.getItem(quizFormDraftKey('u-2', 'l-1'))).not.toBeNull();
  });

  it('"Hủy" asks before it removes the draft', async () => {
    await openQuizEditor(saved);
    edit('Câu 2', 'Đang sửa');
    hidePage();
    click('Hủy');
    expect(confirm.mock.lastCall?.[0]).toBe('Bỏ phần vừa soạn? Bản nháp trên máy cũng bị xóa.');
    expect(readDraft()).not.toBeNull();
    confirm.mockClear().mockReturnValue(true);
    click('Hủy');
    await waitFor(() => expect(where()).toBe(LESSON_URL));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('says so when the browser cannot keep it, and still lets the author write and save', async () => {
    const editor = await openQuizEditor(saved, { [PUT]: saved });
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    edit('Câu 2', 'Đang sửa');
    expect(await screen.findByText(/Trình duyệt không giữ được bản nháp/)).toBeInTheDocument();
    leaveByMenu();
    expect(confirm.mock.lastCall?.[0]).toMatch(/không giữ được bản nháp: rời trang là mất phần vừa sửa/);
    click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
  });

  it('of the other tab stays when this one saves its own', async () => {
    const editor = await openQuizEditor(saved, { [PUT]: saved });
    edit('Câu 2', 'Tab này');
    hidePage();
    const other = JSON.stringify({ ...readDraft(), owner: 'other-tab' });
    localStorage.setItem(KEY, other);
    click('Lưu quiz');
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
    await screen.findByText('Đã lưu quiz.');
    expect(localStorage.getItem(KEY)).toBe(other);
  });
});

describe('While the quiz is being saved', () => {
  it.each([
    ['saved', 'Lưu quiz', PUT],
    ['deleted', 'Xóa quiz', DELETE],
  ])('locks everything that could change it, and gives it back after an error: %s', async (_, name, route) => {
    let answer = (_: Response) => {};
    await openQuizEditor(saved, { [route]: () => new Promise((resolve) => (answer = resolve)) });
    edit('Câu 1', 'Đang sửa');
    openRow('Thông tin chung');
    click('Tạo câu hỏi từ danh sách từ');
    confirm.mockReturnValue(true);
    button(name).focus();
    click(name);
    await waitFor(() => expect(button('Hủy')).toBeDisabled());

    const editor = within(screen.getByRole('region', { name: 'Phần đang soạn' }));
    const isFixed = (control: HTMLElement) => /^(Danh sách câu|Mục|Xem trước)/.test(control.getAttribute('aria-label') ?? control.textContent!.trim());
    for (const item of ['Thông tin chung', 'Bài đọc 1', 'Câu 1']) {
      openRow(item);
      const controls = ['button', 'textbox', 'spinbutton', 'combobox', 'radio'].flatMap((role) => editor.queryAllByRole(role));
      const changing = controls.filter((control) => !isFixed(control));
      expect(changing.length).toBeGreaterThan(4);
      changing.forEach((control) => expect(control).toBeDisabled());
    }
    for (const add of ['Thêm câu hỏi', 'Thêm bài đọc']) expect(button(add)).toBeDisabled();

    await act(async () => answer(conflict()));
    expect(await screen.findByText('Quiz vừa được sửa ở nơi khác.')).toBeInTheDocument();
    expect(button('Lưu quiz')).toBeEnabled();
    expect(field('Câu hỏi')).toBeEnabled();
    expect(field('Câu hỏi')).toHaveValue('Đang sửa');
  });

  it.each([
    ['saved', 'Lưu quiz', PUT, conflict, 'Quiz vừa được sửa ở nơi khác.'],
    // It was deleted after all.
    ['deleted', 'Xóa quiz', DELETE, problem(404, { detail: 'Bài học này chưa có quiz.' }), 'Bài học này chưa có quiz.'],
  ])('keeps the draft after a timeout, and sends the old version again: %s', async (_, name, route, secondAnswer, message) => {
    let answer: () => unknown = () => new Promise(() => {});
    const { calls } = await openQuizEditor(saved, { [route]: () => answer() });
    const sent = () => calls.filter((c) => `${c.method} ${c.path}` === route);
    edit('Câu 1', 'Đang sửa');
    openRow('Thông tin chung');
    confirm.mockReturnValue(true);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    click(name);
    await waitFor(() => expect(button('Hủy')).toBeDisabled());
    await act(() => vi.advanceTimersByTimeAsync(121_000));
    expect(await screen.findByRole('alert')).toHaveTextContent('chưa chắc thao tác đã được lưu');
    expect(sent()).toHaveLength(1);

    answer = secondAnswer;
    click(name);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(sent()).toHaveLength(2);
    expect(sent()[1].body).toEqual(sent()[0].body);
    if (route === PUT) expect(sent()[1].body).toMatchObject({ version: 3 });
    expect(prompts()[0]).toBe('Đang sửa');
  });

  it('deletes the quiz after a question, and returns to the lesson', async () => {
    const app = await openQuizEditor(saved, { [DELETE]: () => undefined });
    openRow('Thông tin chung');
    click('Xóa quiz');
    expect(confirm.mock.lastCall?.[0]).toMatch(/Toàn bộ kết quả làm quiz của người học cũng bị xóa/);
    expect(app.calls.some((c) => c.method === 'DELETE')).toBe(false);
    confirm.mockReturnValue(true);
    click('Xóa quiz');
    expect(await screen.findByText('Đã xóa quiz.')).toBeInTheDocument();
    expect(where()).toBe(LESSON_URL);
  });

  it('left and opened again, waits for that save and starts from what it stored', async () => {
    let answer = (_: unknown) => {};
    const app = await openQuizEditor(saved, { [PUT]: () => new Promise((resolve) => (answer = resolve)) });
    edit('Câu 1', 'Đang sửa');
    click('Lưu quiz');
    confirm.mockReturnValue(true);
    leaveByMenu();
    await waitFor(() => expect(where()).not.toBe(QUIZ_URL));
    act(() => window.history.back());
    expect(await screen.findByText('Đang đợi lần lưu trước xong...')).toBeInTheDocument();

    const stored = { ...saved, version: 4, questions: [{ ...saved.questions[0], prompt: 'Đang sửa' }, ...saved.questions.slice(1)] };
    app.routes[`GET ${QUIZ_API}`] = stored;
    await act(async () => answer(stored));
    await screen.findByRole('button', { name: 'Lưu quiz' });
    expect(prompts()[0]).toBe('Đang sửa');
    await pause();
    expect(where()).toBe(QUIZ_URL);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('Opening the page', () => {
  it('says when the lesson is not in the course, and leads back to it', async () => {
    openApp('/manage/courses/c-1/lessons/gone/quiz');
    expect(await screen.findByText(/Không tìm thấy bài học này trong khóa/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về khóa học' })).toHaveAttribute('href', '/manage/courses/c-1');
  });

  it('shows an error with a retry', async () => {
    const app = openApp(QUIZ_URL, { [`GET ${QUIZ_API}`]: problem(400, { detail: 'Lỗi thử' }) });
    expect(await screen.findByText('Lỗi thử')).toBeInTheDocument();
    app.routes[`GET ${QUIZ_API}`] = saved;
    click('Tải lại');
    expect(await screen.findByRole('button', { name: 'Lưu quiz' })).toBeInTheDocument();
  });
});
