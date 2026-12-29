// LỊCH SỬ THAY ĐỔI
// 2026-12-29: trình soạn quiz cần router vì có hỏi trước khi rời trang
// 2026-12-29: đánh dấu đáp án đúng trước khi lưu, vì giờ là bắt buộc
// 2026-12-28: tạo file

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkedText } from '@/components/MarkedText';
import { QuizEditor } from '@/components/QuizEditor';
import { assignPassage, gatherPassages, groupByPassage, movePassage, moveQuestion } from '@/lib/quizPassages';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRoute } from '@/test/fakeApi';
import type { ManageQuiz, UpsertQuizInput } from '@/types/api';

describe('MarkedText', () => {
  it.each([
    ['The [u]ch[/u]air', 'The <u>ch</u>air'],
    ['[b]bold[/b] [u]line[/u]', '<strong>bold</strong> <u>line</u>'],
    ['[b]a [u]b[/u] c[/b]', '<strong>a <u>b</u> c</strong>'],
    ['[u][/u]', '<u></u>'],
    ['no marks [x] [U]', 'no marks [x] [U]'],
    ['open [u]only', 'open [u]only'],
    ['only closed[/u]', 'only closed[/u]'],
    ['[u]a [b]b[/u] c', '<u>a [b]b</u> c'],
    ['[u]a[/b] b[/u]', '<u>a[/b] b</u>'],
    ['[b]x [u]y[/u]', '[b]x <u>y</u>'],
    ['<img src=x onerror=alert(1)> [u]<b>x</b>[/u]', '&lt;img src=x onerror=alert(1)&gt; <u>&lt;b&gt;x&lt;/b&gt;</u>'],
  ])('%s', (text, html) => {
    const { container } = render(<MarkedText text={text} />);
    expect(container.innerHTML).toBe(html);
  });
});

describe('Order of questions and passages', () => {
  /** "a 1b 1c 2d": question a on its own, b and c of passage 1, d of passage 2. */
  const list = (text: string) =>
    text.split(' ').map((part) => ({
      key: part.charCodeAt(part.length - 1),
      passageKey: part.length > 1 ? Number(part[0]) : null,
    }));
  const show = (items: { key: number; passageKey: number | null }[]) =>
    items.map((i) => `${i.passageKey ?? ''}${String.fromCharCode(i.key)}`).join(' ');
  const key = (letter: string) => letter.charCodeAt(0);

  it('groups neighbours, and shows a passage twice when its questions are apart', () => {
    const groups = groupByPassage(list('a 1b 1c d e 1f'), (i) => i.passageKey);
    expect(groups.map((g) => [g.passage, g.start, g.items.length])).toEqual([[null, 0, 1], [1, 1, 2], [null, 3, 2], [1, 5, 1]]);
    expect(show(gatherPassages(list('a 1b 1c d 2e 1f 2g')))).toBe('a 1b 1c 1f d 2e 2g');
  });

  it.each([
    ['a 1b 1c d', 'a', 1, '1b 1c a d'],
    ['a 1b 1c d', 'd', -1, 'a d 1b 1c'],
    ['a 1b 1c d', 'b', 1, 'a 1c 1b d'],
    ['a b', 'a', 1, 'b a'],
  ] as const)('moves a question: %s, %s by %i', (before, letter, offset, after) => {
    expect(show(moveQuestion(list(before), key(letter), offset))).toBe(after);
  });

  it('keeps a question inside its passage, and the ends where they are', () => {
    const items = list('a 1b 1c 2d');
    expect(moveQuestion(items, key('b'), -1)).toBe(items);
    expect(moveQuestion(items, key('c'), 1)).toBe(items);
    expect(moveQuestion(items, key('a'), -1)).toBe(items);
    expect(movePassage(items, 2, 1)).toBe(items);
    expect(movePassage(items, 9, 1)).toBe(items);
  });

  it('moves a passage with all its questions', () => {
    expect(show(movePassage(list('a 1b 1c 2d 2e'), 1, 1))).toBe('a 2d 2e 1b 1c');
    expect(show(movePassage(list('a 1b 1c 2d 2e'), 1, -1))).toBe('1b 1c a 2d 2e');
  });

  it.each([
    ['a 1b c', 'c', 1, 'a 1b 1c'],
    ['a 1b c', 'a', 1, '1b 1a c'],
    ['1a 1b 1c d', 'a', null, '1b 1c a d'],
    ['1a 1b 2c', 'a', 2, '1b 2c 2a'],
    ['1a 1b c', 'a', 3, '1b 3a c'],
    ['a b c', 'b', 1, 'a 1b c'],
    ['1a b', 'a', null, 'a b'],
  ] as const)('keeps passages together when a question changes passage: %s, %s to %s', (before, letter, passage, after) => {
    expect(show(assignPassage(list(before), key(letter), passage))).toBe(after);
  });
});

describe('Quiz editor with passages', () => {
  afterEach(() => vi.restoreAllMocks());

  const question = (id: string, passageId?: string | null) => ({
    id,
    type: 'TypedAnswer' as const,
    prompt: id,
    audioText: null,
    options: [],
    answers: ['x'],
    explanation: null,
    wordText: null,
    ...(passageId !== undefined && { passageId }),
  });
  const saved: ManageQuiz = {
    version: 3,
    passPercent: 80,
    timeLimitMinutes: 60,
    passages: [
      { id: 'p-1', title: 'First', content: 'Text 1', source: null },
      { id: 'p-2', title: null, content: 'Text 2', source: 'Book' },
    ],
    questions: [question('q-1', null), question('q-2', 'p-1'), question('q-3', 'p-1'), question('q-4', 'p-2')],
  };
  const { passages: _, timeLimitMinutes: __, ...oldQuiz } = { ...saved, questions: [question('q-1')] };

  async function openEditor(get: FakeRoute, put: FakeRoute = saved) {
    const calls = fakeApi({ 'GET /api/manage/lessons/l-1/quiz': get, 'PUT /api/manage/lessons/l-1/quiz': put });
    const onDone = vi.fn();
    // It asks before leaving the page, so it needs a router.
    const router = createMemoryRouter([
      { path: '/', element: <QuizEditor lesson={{ id: 'l-1', title: 'Bài 1' }} language={undefined} onClose={vi.fn()} onDone={onDone} /> },
    ]);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );
    await screen.findByRole('button', { name: 'Lưu quiz' });
    return { onDone, puts: () => calls.filter((c) => c.method === 'PUT').map((c) => c.body as UpsertQuizInput) };
  }
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const type = (label: string, value: string, index = 0) =>
    fireEvent.change(screen.getAllByLabelText(label)[index], { target: { value } });
  const sent = (input: UpsertQuizInput) => input.questions.map((q) => `${q.id ?? 'new'}:${q.passageIndex}`);

  it('sends back what it loaded', async () => {
    const editor = await openEditor(saved);
    click('Lưu quiz');
    await waitFor(() => expect(editor.onDone).toHaveBeenCalledWith('Đã lưu quiz.'));
    expect(editor.puts()[0]).toMatchObject({ version: 3, passPercent: 80, timeLimitMinutes: 60, passages: saved.passages });
    expect(sent(editor.puts()[0])).toEqual(['q-1:null', 'q-2:0', 'q-3:0', 'q-4:1']);
  });

  it('moves passages and questions, and removes the limit', async () => {
    const editor = await openEditor(saved);
    click('Đưa bài đọc 2 và các câu của nó lên');
    // Now q-1, q-4, q-2, q-3.
    fireEvent.change(screen.getAllByLabelText('Thuộc bài đọc')[0], {
      target: { value: screen.getAllByRole('option', { name: 'Bài đọc 1' })[0].getAttribute('value') },
    });
    type('Giới hạn thời gian (phút)', '');
    click('Lưu quiz');
    await waitFor(() => expect(editor.onDone).toHaveBeenCalled());
    const [input] = editor.puts();
    expect(input.passages!.map((p) => p.id)).toEqual(['p-2', 'p-1']);
    expect(sent(input)).toEqual(['q-4:0', 'q-1:0', 'q-2:1', 'q-3:1']);
    expect(input.timeLimitMinutes).toBeNull();
  });

  it('adds a passage with a question, and names it in errors', async () => {
    const editor = await openEditor(
      saved,
      () => new Response(JSON.stringify({ errors: { 'passages[2].Content': ['Quá dài.'], 'questions[4].Prompt': ['Trống.'] } }), { status: 400 })
    );
    click('Thêm bài đọc');
    expect(screen.getByText('Chưa có câu hỏi nào, cần ít nhất một câu.')).toBeInTheDocument();
    type('Nội dung bài đọc', 'New [u]text', 2);
    // Without its pair, as the learner would see it.
    expect(screen.getByText('Người học thấy:').parentElement).toHaveTextContent('New [u]text');
    fireEvent.click(screen.getAllByRole('button', { name: 'Thêm câu vào bài đọc này' })[2]);
    type('Câu hỏi', 'Added', 4);
    type('Câu 5: lựa chọn 1', 'a');
    type('Câu 5: lựa chọn 2', 'b');
    fireEvent.click(screen.getByLabelText('Câu 5: lựa chọn 1 là đáp án đúng'));
    click('Lưu quiz');
    expect(await screen.findByText('Bài đọc 3: Quá dài.')).toBeInTheDocument();
    expect(screen.getByText('Câu 5: Trống.')).toBeInTheDocument();
    expect(editor.puts()[0].passages![2]).toEqual({ title: null, content: 'New [u]text', source: null });
    expect(sent(editor.puts()[0])[4]).toBe('new:2');
  });

  it('asks before deleting a passage, and keeps its questions', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const editor = await openEditor(saved);
    click('Xóa bài đọc 1');
    expect(confirm).toHaveBeenCalledWith('Xóa bài đọc này? Các câu hỏi của nó (câu 2 đến 3) vẫn được giữ.');
    expect(screen.getByDisplayValue('Text 1')).toBeInTheDocument();
    click('Xóa bài đọc 1');
    click('Lưu quiz');
    await waitFor(() => expect(editor.onDone).toHaveBeenCalled());
    expect(sent(editor.puts()[0])).toEqual(['q-1:null', 'q-2:null', 'q-3:null', 'q-4:0']);
  });

  it('offers and sends nothing new for a quiz of an older API', async () => {
    const editor = await openEditor(oldQuiz, oldQuiz);
    expect(screen.queryByRole('button', { name: 'Thêm bài đọc' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Giới hạn thời gian (phút)')).not.toBeInTheDocument();
    click('Lưu quiz');
    await waitFor(() => expect(editor.onDone).toHaveBeenCalled());
    expect(Object.keys(editor.puts()[0])).toEqual(['version', 'passPercent', 'questions']);
    expect(editor.puts()[0].questions[0]).not.toHaveProperty('passageIndex');
  });

  it('does not close when an older API created the quiz without its limit, and can save again', async () => {
    const answers: FakeRoute[] = [{ ...oldQuiz, version: 1 }, saved];
    const editor = await openEditor(null, () => answers.shift());
    type('Câu hỏi', 'New');
    type('Câu 1: lựa chọn 1', 'a');
    type('Câu 1: lựa chọn 2', 'b');
    fireEvent.click(screen.getByLabelText('Câu 1: lựa chọn 1 là đáp án đúng'));
    type('Giới hạn thời gian (phút)', '60');
    click('Lưu quiz');
    expect(await screen.findByText(/bài đọc và giới hạn thời gian chưa được lưu/)).toBeInTheDocument();
    expect(editor.onDone).not.toHaveBeenCalled();

    click('Lưu quiz');
    await waitFor(() => expect(editor.onDone).toHaveBeenCalled());
    expect(editor.puts().map((p) => [p.version, p.questions[0].id, p.timeLimitMinutes])).toEqual([
      [null, undefined, 60],
      [1, 'q-1', 60],
    ]);
  });
});
