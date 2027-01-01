// LỊCH SỬ THAY ĐỔI
// 2027-01-01: mở lại mục đã bấm khi có kết quả; gõ sai ở ô của bài; nhãn nút đổi câu khi bài đọc đã bị xóa
// 2027-01-01: tạo file, ghép đề: câu cần tránh, số câu, đổi câu, bỏ lượt, khóa khi đang chờ, đường vào, API cũ

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toQuizForm } from '@/lib/quizForm';
import { availableCount, canMix, replaceUnits, toAvoid, toTaken } from '@/lib/quizMix';
import type { MixUnit } from '@/lib/quizMix';
import { closeApp, openApp, openedRow, openQuizEditor, openRow, prompts, QUIZ_URL, rows, typedQuestion, where } from '@/test/quizEditor';
import type { FakeRoute } from '@/test/fakeApi';
import type { CourseQuizSummary, ManageQuiz, QuestionGroup, QuizMix, QuizMixInput } from '@/types/api';

const QUIZZES = 'GET /api/manage/courses/c-1/quizzes';
const MIX = 'POST /api/manage/courses/c-1/quiz-mix';
const PUT = 'PUT /api/manage/lessons/l-1/quiz';

const group = (count: number, type: QuestionGroup['types'][number] = 'TypedAnswer', isPassage = false): QuestionGroup =>
  ({ isPassage, count, types: [type] });
const source = (lessonId: string, chapterId: string, questionGroups?: QuestionGroup[]): CourseQuizSummary => ({
  lessonId, title: `Bài ${lessonId}`, chapterId, chapterTitle: `Chương ${chapterId}`, attemptedLearners: 0, passedLearners: 0,
  averageScorePercent: null, lastSubmittedAt: null, ...(questionGroups && { questionGroups }),
});
const quizzes = [
  source('l-1', 'A', [group(9)]),
  source('l-2', 'A', [group(6), group(2, 'SingleChoice')]),
  source('l-3', 'A', [group(4, 'TypedAnswer', true)]),
  source('l-4', 'B', [group(30)]),
];
const courseQuizzes = { learnerCount: 1, quizzes, chapters: [] };

type MixQuestion = QuizMix['questions'][number];
const mixQuestion = (prompt: string, passageIndex: number | null = null, lessonId = 'l-2'): MixQuestion => ({
  lessonId, type: 'TypedAnswer', prompt, audioText: null, options: [], answers: ['x'], explanation: `E ${prompt}`, wordText: `W ${prompt}`,
  passageIndex,
});
const mixed = (questions: MixQuestion[], picks: QuizMix['picks'] = [{ takenCount: questions.length, shortfall: null }]): QuizMix => ({
  questions, picks,
  passages: questions.some((q) => q.passageIndex !== null) ? [{ title: 'Đoạn', content: 'Nội dung đoạn', source: 'Nguồn' }] : [],
});
/** Answers one after the other. */
const answering = (...answers: QuizMix[]) => () => answers.shift();

const saved: ManageQuiz = { version: 3, passPercent: 80, timeLimitMinutes: null, passages: [], questions: [typedQuestion('q-1', null)] };
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const count = (name: string) => screen.getByRole('spinbutton', { name: `Số câu lấy từ ${name}` });
const ask = (name: string, value: string) => fireEvent.change(count(name), { target: { value } });
const confirm = vi.fn<(question?: string) => boolean>();

async function openPanel(quiz: FakeRoute, mix: FakeRoute, extra: Record<string, FakeRoute> = {}) {
  const app = await openQuizEditor(quiz, { [QUIZZES]: courseQuizzes, [MIX]: mix, ...extra });
  openRow('Thông tin chung');
  fireEvent.click(await screen.findByRole('button', { name: 'Lấy câu từ khóa này' }));
  return { ...app, mixes: () => app.calls.filter((c) => c.path.endsWith('/quiz-mix')).map((c) => c.body as QuizMixInput) };
}
/** Takes questions from chapter A. */
async function take(value = '2') {
  ask('Chương A', value);
  click('Lấy ngẫu nhiên');
  await waitFor(() => expect(button('Lấy ngẫu nhiên')).toBeEnabled());
}

beforeEach(() => {
  confirm.mockReset().mockReturnValue(false);
  vi.spyOn(window, 'confirm').mockImplementation(confirm);
});
afterEach(() => {
  vi.restoreAllMocks();
  closeApp();
});

describe('What the mix is made of', () => {
  it('counts a passage only when all its questions are of the chosen types', () => {
    const list = [source('l', 'A', [group(3), { isPassage: true, count: 5, types: ['TypedAnswer', 'NumberAnswer'] }])];
    expect(availableCount(list, ['TypedAnswer'])).toBe(3);
    expect(availableCount(list, ['TypedAnswer', 'NumberAnswer'])).toBe(8);
    expect(canMix(list)).toBe(true);
    expect(canMix(list, 'l')).toBe(false);
    expect(canMix([source('l', 'A')])).toBe(false);
  });

  const unit = (prompt: string, size = 1): MixUnit => ({ passage: null, questions: Array.from({ length: size }, (_, i) => mixQuestion(`${prompt}${i}`)) });
  const keys = (from: number) => () => from++;
  const sourceOf = () => ({ takeId: 1, pick: { chapterId: 'A', count: 1 }, types: null, prefersMissed: false });

  it('avoids the draft, the original of an edited question, and what was swapped', () => {
    const added = toTaken(mixed([mixQuestion('One'), mixQuestion('In', 0), mixQuestion('Two')]), sourceOf, keys(100));
    let form = replaceUnits(toQuizForm(saved), [], added, keys(200));
    form = { ...form, questions: [...form.questions.map((d) => (d.prompt === 'One' ? { ...d, prompt: 'Edited' } : d)), { ...form.questions[0], key: 300, prompt: '' }] };
    const avoid = toAvoid(form, added.units, [unit('Old')]);
    expect(avoid.questions.map((q) => q.prompt).sort()).toEqual(['Edited', 'In', 'Old0', 'One', 'Two', 'q-1']);
    expect(avoid.passages).toEqual([{ title: 'Đoạn', content: 'Nội dung đoạn' }]);
    expect(avoid.questions.find((q) => q.prompt === 'In')!.passageIndex).toBe(0);

    // Deleted by the author: the original may come again.
    const without = { ...form, questions: form.questions.filter((d) => d.prompt !== 'Edited') };
    expect(toAvoid(without, added.units, []).questions.map((q) => q.prompt)).not.toContain('One');
  });

  it('forgets the oldest swapped questions before the API would refuse the list', () => {
    const swapped = Array.from({ length: 70 }, (_, i) => unit(`S${i}-`, 5));
    const { questions } = toAvoid(toQuizForm(saved), [], swapped);
    expect(questions.length).toBeLessThanOrEqual(300);
    const sent = questions.map((q) => q.prompt);
    expect(sent).toContain('q-1');
    expect(sent).toContain('S69-0');
    expect(sent).not.toContain('S0-0');

    const passages = Array.from({ length: 120 }, (_, i): MixUnit => ({ passage: { title: null, content: `P${i}`, source: null }, questions: [mixQuestion(`${i}`)] }));
    expect(toAvoid(toQuizForm(saved), [], passages).passages).toHaveLength(100);
  });

  it('leaves out what the API would refuse', () => {
    const long = { ...typedQuestion('long', null), answers: ['y'.repeat(301)] };
    const many = { ...typedQuestion('many', null), answers: Array.from({ length: 11 }, (_, i) => `${i}`) };
    const broken = { ...typedQuestion('broken', null), prompt: 'a\0' };
    const form = toQuizForm({ ...saved, questions: [long, many, broken, typedQuestion('fine', null)] });
    expect(toAvoid(form, [], []).questions.map((q) => q.prompt)).toEqual(['fine']);
  });
});

describe('The panel', () => {
  it('takes questions by chapter or by lesson, but not both, and says how many there will be', async () => {
    const { mixes } = await openPanel(saved, mixed([mixQuestion('New 1'), mixQuestion('New 2')]));
    // The lesson being edited is no source.
    expect(screen.getByText('12 câu')).toBeInTheDocument();
    ask('Chương A', '5');
    expect(screen.getByText('Lấy 5 câu, đề sẽ có 6 câu.')).toBeInTheDocument();
    click('Chương A');
    expect(screen.queryByText('Bài l-1')).not.toBeInTheDocument();
    expect(count('Bài l-2')).toBeDisabled();
    ask('Chương A', '');
    ask('Bài l-2', '3');
    ask('Bài l-3', '9');
    expect(count('Chương A')).toBeDisabled();
    expect(count('Chương A')).toHaveValue(12);
    expect(screen.getByText('Chỉ có 4 câu.')).toBeInTheDocument();
    expect(screen.getByText('Lấy tối đa 7 câu, đề sẽ có tối đa 8 câu.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chọn đáp án' }));
    expect(screen.getByText('10 câu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ưu tiên câu lớp hay sai' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Trộn thứ tự câu' }));
    click('Lấy ngẫu nhiên');
    await waitFor(() => expect(mixes()).toHaveLength(1));
    expect(mixes()[0]).toMatchObject({
      picks: [{ lessonId: 'l-2', count: 3 }, { lessonId: 'l-3', count: 9 }],
      types: ['TypedAnswer', 'NumberAnswer'], prefersMissed: true, isShuffled: true, exceptLessonId: 'l-1', passageRoom: 20,
    });
  });

  it('complains only where something wrong was typed', async () => {
    const errors = vi.spyOn(console, 'error');
    await openPanel(saved, mixed([]));
    click('Chương A');
    ask('Bài l-2', '1.5');
    ask('Bài l-3', '2');
    expect(screen.getAllByText('Nhập số nguyên.')).toHaveLength(1);
    expect(count('Bài l-2')).toBeInvalid();
    expect(count('Chương A')).toBeDisabled();
    expect(count('Chương A')).toHaveValue(null);
    expect(count('Chương A')).not.toBeInvalid();
    expect(button('Lấy ngẫu nhiên')).toBeDisabled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('lists two chapters of the same name', async () => {
    const errors = vi.spyOn(console, 'error');
    const same = [source('l-2', 'A', [group(6)]), { ...source('l-4', 'B', [group(30)]), chapterTitle: 'Chương A' }];
    await openPanel(saved, mixed([mixQuestion('New')], [{ takenCount: 1, shortfall: null }, { takenCount: 0, shortfall: 'NotEnough' }]), {
      [QUIZZES]: { ...courseQuizzes, quizzes: same },
    });
    for (const field of screen.getAllByRole('spinbutton', { name: 'Số câu lấy từ Chương A' })) fireEvent.change(field, { target: { value: '1' } });
    click('Lấy ngẫu nhiên');
    expect(await screen.findByText('Chương A: 1 câu.')).toBeInTheDocument();
    expect(screen.getByText(/^Chương A: xin 1, không lấy được câu nào/)).toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });

  it('warns before the take when it would be too much', async () => {
    const full = { ...saved, questions: Array.from({ length: 95 }, (_, i) => typedQuestion(`q-${i}`, null)) };
    const { mixes } = await openPanel(full, mixed([]));
    ask('Chương B', '5');
    expect(button('Lấy ngẫu nhiên')).toBeEnabled();
    ask('Chương B', '6');
    expect(screen.getByText('Đề tối đa 100 câu, đang có 95 câu: xin 6 câu là thừa 1 câu.')).toBeInTheDocument();
    expect(button('Lấy ngẫu nhiên')).toBeDisabled();
    ask('Chương B', '1.5');
    expect(button('Lấy ngẫu nhiên')).toBeDisabled();
    expect(mixes()).toEqual([]);
  });

  it('adds complete copies to the end, says what is missing, and saves them as new', async () => {
    const answer = mixed([mixQuestion('In 1', 0), mixQuestion('In 2', 0), mixQuestion('New')], [{ takenCount: 3, shortfall: 'WholePassages' }]);
    const { puts } = await openPanel(saved, answer, { [PUT]: saved });
    await take('4');
    expect(prompts()).toEqual(['q-1', 'In 1', 'In 2', 'New']);
    const result = screen.getByText('Chương A: xin 4, lấy được 3, vì bài đọc đi cả cụm.').closest('[data-field]');
    await waitFor(() => expect(result).toHaveFocus());
    click('Lưu quiz');
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0].passages).toEqual([{ title: 'Đoạn', content: 'Nội dung đoạn', source: 'Nguồn' }]);
    expect(puts()[0].questions.map((q) => [q.id, q.passageIndex, q.explanation, q.wordText])).toEqual([
      ['q-1', null, null, null], [undefined, 0, 'E In 1', 'W In 1'], [undefined, 0, 'E In 2', 'W In 2'], [undefined, null, 'E New', 'W New'],
    ]);
  });

  it('locks the draft and Save while it waits, and a double click asks once', async () => {
    let answer!: (mix: QuizMix) => void;
    const { mixes, puts } = await openPanel(saved, () => new Promise((resolve) => (answer = resolve)));
    ask('Chương A', '1');
    const form = button('Lấy ngẫu nhiên').closest('form')!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
      fireEvent.click(button('Lưu quiz'));
    });
    await waitFor(() => expect(button('Lưu quiz')).toBeDisabled());
    expect(count('Chương A')).toBeDisabled();
    expect(button('Hủy')).toBeEnabled();
    await waitFor(() => expect(mixes()).toHaveLength(1));
    await act(async () => answer(mixed([mixQuestion('New')])));
    await waitFor(() => expect(prompts()).toEqual(['q-1', 'New']));
    expect(mixes()).toHaveLength(1);
    expect(puts()).toEqual([]);
  });

  const notHidden = () => expect(screen.getByRole('region', { name: 'Phần đang soạn' }).classList).not.toContain('hidden');
  const waysOut = {
    'another question': () => openRow('Câu 1'),
    'the list of a phone': () => click('Danh sách câu'),
    'the preview': () => click('Xem trước'),
  };
  it.each(Object.entries(waysOut))('comes back with what was taken from %s', async (_, lookElsewhere) => {
    let answer!: (mix: QuizMix | Response) => void;
    await openPanel(saved, () => new Promise((resolve) => (answer = resolve)));
    for (const isRefused of [false, true]) {
      ask('Chương A', '1');
      click('Lấy ngẫu nhiên');
      await waitFor(() => expect(button('Lưu quiz')).toBeDisabled());
      lookElsewhere();
      await act(async () => answer(isRefused ? new Response('{}', { status: 400 }) : mixed([mixQuestion('New')])));
      await waitFor(() => expect(openedRow()).toBe('Thông tin chung'));
      notHidden();
      const notice = isRefused ? screen.getByRole('alert') : screen.getByText('Chương A: 1 câu.').closest('[data-field]');
      await waitFor(() => expect(notice).toHaveFocus());
    }
  });

  it('keeps the draft and moves to the message after an error', async () => {
    await openPanel(saved, () => new Response('{}', { status: 500 }));
    ask('Chương A', '1');
    click('Lấy ngẫu nhiên');
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(prompts()).toEqual(['q-1']);
  });

  it('is not there for an API that cannot mix', async () => {
    await openQuizEditor(saved, { [QUIZZES]: { ...courseQuizzes, quizzes: [source('l-2', 'A')] } });
    openRow('Thông tin chung');
    await waitFor(() => expect(button('Nhập từ Word, Excel')).toBeInTheDocument());
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(screen.queryByRole('button', { name: 'Lấy câu từ khóa này' })).not.toBeInTheDocument();
  });
});

describe('Undoing a take', () => {
  it('goes back take by take, and asks when something was written by hand', async () => {
    const answers = answering(mixed([mixQuestion('A1'), mixQuestion('A2')]), mixed([mixQuestion('B1', 0)]));
    await openPanel(saved, answers);
    await take();
    await take();
    expect(prompts()).toEqual(['q-1', 'A1', 'A2', 'B1']);
    // A question of the author's own in the passage that was taken.
    openRow('Bài đọc 1');
    click('Thêm câu vào bài đọc này');
    openRow('Câu 2');
    fireEvent.change(screen.getByRole('textbox', { name: 'Câu hỏi' }), { target: { value: 'A1 edited' } });
    openRow('Thông tin chung');
    click('Bỏ lượt vừa lấy (1 câu)');
    expect(confirm).toHaveBeenLastCalledWith('Bỏ lượt vừa lấy? Sẽ mất cả câu bạn tự thêm vào bài đọc: 5.');
    expect(prompts()).toHaveLength(5);
    confirm.mockReturnValue(true);
    click('Bỏ lượt vừa lấy (1 câu)');
    expect(rows().join()).not.toContain('Bài đọc');
    click('Bỏ lượt vừa lấy (2 câu)');
    expect(confirm).toHaveBeenLastCalledWith('Bỏ lượt vừa lấy? Sẽ mất cả câu đã sửa tay: 2.');
    expect(prompts()).toEqual(['q-1']);
    expect(screen.queryByRole('button', { name: /Bỏ lượt/ })).not.toBeInTheDocument();
  });

  it('leaves a blank question when there was nothing else', async () => {
    const quiz = () => new Response('{}', { status: 404 });
    await openPanel(quiz, mixed([mixQuestion('New')]));
    await take('1');
    expect(prompts()).toEqual(['New']);
    click('Bỏ lượt vừa lấy (1 câu)');
    expect(prompts()).toHaveLength(1);
    expect(prompts()).not.toContain('New');
    openRow('Câu 1');
    expect(screen.getByRole('textbox', { name: 'Câu hỏi' })).toHaveValue('');
  });
});

describe('"Đổi câu khác"', () => {
  it('puts another question in the same place, which then never comes back', async () => {
    const { mixes } = await openPanel(saved, answering(mixed([mixQuestion('A1'), mixQuestion('A2')]), mixed([mixQuestion('A3')]), mixed([], [{ takenCount: 0, shortfall: 'NotEnough' }])));
    await take();
    openRow('Câu 1');
    expect(screen.queryByRole('button', { name: 'Đổi câu khác' })).not.toBeInTheDocument();
    openRow('Câu 2');
    click('Đổi câu khác');
    await waitFor(() => expect(prompts()).toEqual(['q-1', 'A3', 'A2']));
    expect(mixes()[1]).toMatchObject({ picks: [{ chapterId: 'A', count: 1 }], types: null, isShuffled: false });
    expect(openedRow()).toMatch(/^Câu 2/);
    await waitFor(() => expect(screen.getByText('Đã đổi sang câu này.').closest('[role]')).toHaveFocus());

    click('Đổi câu khác');
    // Meanwhile another one is read.
    openRow('Câu 3');
    const none = await screen.findByText('Ở chương này không còn câu nào khác để đổi.');
    expect(openedRow()).toMatch(/^Câu 2/);
    expect(mixes()[2].avoid.questions.map((q) => q.prompt).sort()).toEqual(['A1', 'A2', 'A3', 'q-1']);
    await waitFor(() => expect(none.closest('[role]')).toHaveFocus());
    expect(prompts()).toEqual(['q-1', 'A3', 'A2']);
  });

  it('swaps a whole passage, with room for the one that goes', async () => {
    const twenty: ManageQuiz = {
      ...saved,
      passages: Array.from({ length: 19 }, (_, i) => ({ id: `p-${i}`, title: null, content: `T${i}`, source: null })),
      questions: Array.from({ length: 19 }, (_, i) => typedQuestion(`q-${i}`, `p-${i}`)),
    };
    const { mixes } = await openPanel(twenty, answering(mixed([mixQuestion('In 1', 0), mixQuestion('In 2', 0)]), mixed([mixQuestion('Single')])));
    await take();
    expect(mixes()[0].passageRoom).toBe(1);
    openRow('Câu 21');
    click('Đổi cả bài đọc');
    await waitFor(() => expect(prompts().slice(19)).toEqual(['Single']));
    expect(mixes()[1]).toMatchObject({ passageRoom: 1, picks: [{ chapterId: 'A', count: 2 }] });
    expect(screen.getByText('Đã đổi 2 câu của bài đọc cũ thành 1 câu mới.')).toBeInTheDocument();
  });

  it('says which questions go when the passage is no longer what was taken', async () => {
    confirm.mockReturnValue(true);
    const { mixes } = await openPanel(saved, mixed([mixQuestion('In 1', 0), mixQuestion('In 2', 0), mixQuestion('In 3', 0), mixQuestion('Single')]));
    await take('4');
    openRow('Câu 2');
    expect(button('Đổi cả bài đọc')).toBeInTheDocument();
    openRow('Câu 4');
    fireEvent.change(screen.getByRole('combobox', { name: 'Thuộc bài đọc' }), { target: { value: '' } });
    expect(button('Đổi cả bài đọc và câu 4')).toBeInTheDocument();

    openRow('Bài đọc 1');
    click('Xóa bài đọc 1');
    openRow('Câu 3');
    expect(button('Đổi câu 2 đến 4')).toBeInTheDocument();
    // Another question between them.
    click('Đưa câu 3 xuống');
    click('Đưa câu 4 xuống');
    openRow('Câu 2');
    expect(button('Đổi câu 2, 3, 5')).toBeInTheDocument();
    confirm.mockReturnValue(false);
    click('Đổi câu 2, 3, 5');
    expect(confirm.mock.lastCall![0]).toMatch(/^Đổi câu 2, 3, 5\? Sẽ mất/);
    expect(mixes()).toHaveLength(1);

    confirm.mockReturnValue(true);
    click('Xóa câu 2');
    openRow('Câu 4');
    click('Xóa câu 4');
    openRow('Câu 2');
    expect(button('Đổi câu khác')).toBeInTheDocument();
  });

  it('asks first when the question was edited', async () => {
    const { mixes } = await openPanel(saved, mixed([mixQuestion('A1')]));
    await take('1');
    openRow('Câu 2');
    fireEvent.change(screen.getByRole('textbox', { name: 'Câu hỏi' }), { target: { value: 'Mine' } });
    click('Đổi câu khác');
    expect(confirm).toHaveBeenCalledWith('Đổi câu này? Sẽ mất câu đã sửa tay: 2.');
    expect(mixes()).toHaveLength(1);
  });
});

describe('The ways in', () => {
  const assignments = { 'GET /api/manage/courses/c-1/assignments': [], [QUIZZES]: courseQuizzes };

  it('saves a homework draft first and opens the editor at the panel', async () => {
    const homework = {
      id: 'a-1', courseId: 'c-1', title: 'Đề luyện', note: null, dueAt: '2099-01-01T00:00:00Z', maxAttempts: 1, allowLate: true,
      showAnswersAfterDue: false, isForWholeClass: true, learnerIds: [], assignedAt: null, version: 1, questionCount: 0, learnersWithAttempts: 0,
    };
    const { calls } = openApp('/manage/courses/c-1/exercises', {
      ...assignments, 'POST /api/manage/courses/c-1/assignments': homework, 'GET /api/manage/assignments/a-1': homework,
    });
    fireEvent.click(await screen.findByRole('link', { name: 'Ghép đề' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Làm bài gì' })).toHaveValue('mix'));
    expect(where()).toContain('lesson=mix');
    fireEvent.click(screen.getByRole('radio', { name: 'Sau hạn nộp' }));
    expect(screen.getByText(/nếu làm quiz gốc trong chương/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tên bài' }), { target: { value: 'Đề luyện' } });
    click('Lưu nháp và soạn đề');
    expect(await screen.findByRole('region', { name: 'Lấy câu từ khóa này' })).toBeInTheDocument();
    expect(where()).toBe('/manage/courses/c-1/homework/a-1/quiz?mix=1');
    expect(calls.find((c) => c.method === 'POST')!.body).not.toHaveProperty('sourceLessonId');
    // Every lesson is a source here.
    expect(await screen.findByText('21 câu')).toBeInTheDocument();
  });

  it('offers nothing with an older API, also not by the address', async () => {
    openApp('/manage/courses/c-1/exercises/new?lesson=mix', { ...assignments, [QUIZZES]: { ...courseQuizzes, quizzes: [source('l-2', 'A')] } });
    expect(await screen.findByText(/Chưa ghép đề được/)).toBeInTheDocument();
    expect(within(screen.getByRole('combobox', { name: 'Làm bài gì' })).queryByRole('option', { name: /Ghép đề/ })).not.toBeInTheDocument();
  });

  it('says so when the course has nothing to take', async () => {
    openApp(`${QUIZ_URL}?mix=1`, { 'GET /api/manage/lessons/l-1/quiz': saved, [QUIZZES]: { ...courseQuizzes, quizzes: [quizzes[0]] } });
    expect(await screen.findByText(/Khóa chưa có câu nào để lấy/)).toBeInTheDocument();
  });
});
