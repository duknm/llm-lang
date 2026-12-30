// LỊCH SỬ THAY ĐỔI
// 2026-12-30: thêm ca lời báo của hàng nút, tự đóng công thức, nhắc đáp án nhiều dòng
// 2026-12-30: tạo file, khóa không gắn ngôn ngữ, câu trả lời bằng số và công thức trong trang soạn quiz và trang làm quiz

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttemptQuestions } from '@/components/AttemptQuestions';
import { CourseLabels } from '@/components/CourseLabels';
import { QuizQuestionStats } from '@/components/manage/QuizQuestionStats';
import type { ClassQuiz } from '@/components/manage/QuizQuestionStats';
import { useOpenQuestion } from '@/components/QuestionWindow';
import { readExamText } from '@/lib/examText';
import { findProblems, toQuestionDraft, toQuizForm, toQuizInput } from '@/lib/quizForm';
import { closeApp, LESSON_URL, openApp, openedRow, openQuizEditor, openRow, QUIZ_API, where } from '@/test/quizEditor';
import type { CourseSummary, ManageQuiz, QuestionStats, UpsertCourseInput } from '@/types/api';

const PUT = `PUT ${QUIZ_API}`;
const question = (id: string, extra: Partial<ManageQuiz['questions'][number]> = {}): ManageQuiz['questions'][number] => ({
  id, type: 'NumberAnswer', prompt: `Prompt ${id}`, audioText: null, options: [], answers: ['0,5'], explanation: null, wordText: null,
  passageId: null, ...extra,
});
const quizOf = (...questions: ManageQuiz['questions']): ManageQuiz => ({ version: 1, passPercent: 80, timeLimitMinutes: null, passages: [], questions });

const chinese = { code: 'zh', name: 'Tiếng Trung', nativeName: '中文', direction: 'ltr', fontFamily: 'Noto', ttsLocale: 'zh-CN' };
const maths = {
  id: 'c-1', ownerId: 'u-1', ownerName: 'Miz', slug: 'khoa', title: 'Khóa một', description: '', level: 'Beginner', languageCode: null as string | null,
  languageName: null as string | null, track: 'Toán 6', status: 'Draft', visibility: 'Public', orderIndex: 1, chapterCount: 1, lessonCount: 1,
  completedLessons: 0, progressPercent: 0, isEnrolled: false, sequentialLock: false,
  chapters: [{ id: 'ch-1', courseId: 'c-1', title: 'Chương 1', orderIndex: 1, lessons: [{ id: 'l-1', chapterId: 'ch-1', title: 'Bài 1', orderIndex: 1, isCompleted: false }] }],
};
const mathsCourse = { 'GET /api/manage/courses/c-1': maths };
const lessonWith = (words: object[]) => ({
  id: 'l-1', chapterId: 'ch-1', courseId: 'c-1', courseSlug: 'khoa', courseTitle: 'Khóa một', chapterTitle: 'Chương 1', title: 'Bài 1',
  contentMarkdown: 'Nội dung bài', videoUrl: null, orderIndex: 1, language: null, words, isCompleted: false, quiz: null,
});
const word = { text: 'cat', textAlt: null, reading: null, meaningVi: 'mèo', example: null };

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const box = (name: string | RegExp) => screen.getByRole<HTMLTextAreaElement>('textbox', { name });
const type = (name: string | RegExp, value: string) => fireEvent.change(box(name), { target: { value } });
const toolbar = () => screen.queryByRole('toolbar', { name: 'Chèn công thức' });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));

beforeEach(() => void vi.spyOn(window, 'confirm').mockReturnValue(true));
afterEach(() => {
  vi.restoreAllMocks();
  closeApp();
});

describe('A course without a language', () => {
  const save = () => fireEvent.click(button('Lưu khóa học'));
  const language = () => screen.getByLabelText<HTMLSelectElement>('Ngôn ngữ');
  const openNew = async () => {
    const app = openApp('/manage/courses', { 'GET /api/manage/courses': [], 'POST /api/manage/courses': maths }, [chinese]);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo khóa học' }));
    await screen.findByRole('option', { name: 'Tiếng Trung' });
    fireEvent.change(screen.getByLabelText('Tên khóa học'), { target: { value: 'Toán' } });
    return { ...app, posts: () => app.calls.filter((c) => c.method === 'POST').map((c) => c.body as UpsertCourseInput) };
  };

  it('has to be chosen for a new course, and is sent as an empty code', async () => {
    const { posts } = await openNew();
    expect(language()).toBeInvalid();
    save();
    await settle();
    expect(posts()).toEqual([]);

    fireEvent.change(language(), { target: { value: screen.getByRole<HTMLOptionElement>('option', { name: 'Không gắn ngôn ngữ (Toán, môn khác)' }).value } });
    expect(language()).toBeValid();
    save();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].languageCode).toBe('');
  });

  it('is what an old course without one opens with, and it can be saved', async () => {
    const { calls } = openApp('/manage/courses/c-1/settings', { ...mathsCourse, 'PUT /api/manage/courses/c-1': maths }, [chinese]);
    const title = await screen.findByLabelText('Tên khóa học');
    expect(language().selectedOptions[0]).toHaveTextContent('Không gắn ngôn ngữ (Toán, môn khác)');
    fireEvent.change(title, { target: { value: 'Tên khác' } });
    save();
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ title: 'Tên khác', languageCode: '' }));
  });

  it('is refused by the API when there are words, and the form says why', async () => {
    const detail = 'Khóa học đã có từ vựng nên không bỏ ngôn ngữ được.';
    openApp('/manage/courses/c-1/settings', {
      'GET /api/manage/courses/c-1': { ...maths, languageCode: 'zh', languageName: 'Tiếng Trung' },
      'PUT /api/manage/courses/c-1': () => new Response(JSON.stringify({ detail }), { status: 409 }),
    }, [chinese]);
    await screen.findByRole('option', { name: 'Tiếng Trung' });
    fireEvent.change(language(), { target: { value: '-' } });
    save();
    expect(await screen.findByText(detail)).toBeInTheDocument();
    expect(language()).toHaveValue('-');
  });

  it('leaves no empty label', () => {
    const { container } = render(<CourseLabels course={maths as unknown as CourseSummary} />);
    expect([...container.querySelectorAll('span')].map((label) => label.textContent)).toEqual(['Cơ bản', 'Toán 6']);
  });

  const tabs = () => within(screen.getByRole('navigation', { name: 'Các phần của bài' })).getAllByRole('link').map((tab) => tab.textContent);

  it('has no tab for words, and its address leads to the lecture', async () => {
    openApp('/manage/courses/c-1?lesson=l-1&tab=words', { ...mathsCourse, 'GET /api/lessons/l-1': lessonWith([]) });
    expect(await screen.findByText('Nội dung bài')).toBeInTheDocument();
    expect(tabs()).toEqual(['Bài giảng', 'Quiz']);
    expect(where()).toBe('/manage/courses/c-1?lesson=l-1');
  });

  it('keeps the tab for words that are there', async () => {
    openApp('/manage/courses/c-1?lesson=l-1&tab=words', { ...mathsCourse, 'GET /api/lessons/l-1': lessonWith([word]) });
    expect(await screen.findByText('mèo')).toBeInTheDocument();
    expect(tabs()).toEqual(['Bài giảng', 'Từ vựng', 'Quiz']);
  });

  it.each([
    ['without words', [], false],
    ['with words', [{ ...word, id: 'w-1' }], true],
  ])('a lesson %s: the editor hides what is only for languages, unless there is something in it', async (_, words, isOffered) => {
    const { calls } = await openQuizEditor(quizOf(question('q-1'), question('q-2', { audioText: 'x', wordText: 'cat' })), {
      ...mathsCourse, 'GET /api/manage/lessons/l-1/words': { version: 1, words },
    });
    openRow('Thông tin chung');
    await waitFor(() => expect(calls.some((c) => c.path === '/api/manage/lessons/l-1/words')).toBe(true));
    await settle();
    expect(screen.queryAllByRole('button', { name: 'Tạo câu hỏi từ danh sách từ' })).toHaveLength(isOffered ? 1 : 0);

    openRow('Câu 1');
    expect(screen.queryByRole('textbox', { name: /^Chữ để đọc thành tiếng/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /^Từ được kiểm tra/ })).not.toBeInTheDocument();
    openRow('Câu 2');
    // It stays while it is being emptied.
    type(/^Chữ để đọc thành tiếng/, '');
    expect(box(/^Chữ để đọc thành tiếng/)).toHaveValue('');
    expect(box(/^Từ được kiểm tra/)).toHaveValue('cat');
  });

  it('a course with a language keeps all of it, also while the languages are not loaded', async () => {
    await openQuizEditor(quizOf(question('q-1', { type: 'TypedAnswer' })), { 'GET /api/languages': () => new Promise(() => {}) });
    expect(box(/^Chữ để đọc thành tiếng/)).toBeInTheDocument();
    expect(box(/^Từ được kiểm tra/)).toBeInTheDocument();
    expect(toolbar()).not.toBeInTheDocument();
    openRow('Thông tin chung');
    expect(button('Tạo câu hỏi từ danh sách từ')).toBeInTheDocument();
  });
});

describe('A question answered with a number', () => {
  it('keeps what was typed when the type changes back and forth, and is saved as its type', async () => {
    const editor = await openQuizEditor(quizOf(question('q-1', { type: 'TypedAnswer', answers: ['0,5', '1/3'] })), { [PUT]: quizOf(question('q-1')) });
    const kind = screen.getByRole('combobox', { name: 'Loại câu 1' });
    for (const next of ['NumberAnswer', 'SingleChoice', 'TypedAnswer', 'NumberAnswer']) fireEvent.change(kind, { target: { value: next } });
    expect(box(/^Đáp án được chấp nhận/)).toHaveValue('0,5\n1/3');
    fireEvent.click(button('Lưu quiz'));
    await waitFor(() => expect(editor.puts()).toHaveLength(1));
    expect(editor.puts()[0].questions[0]).toMatchObject({ type: 'NumberAnswer', options: [], answers: ['0,5', '1/3'] });
  });

  it('is not saved with an answer that is unclear or no number, and says which one', async () => {
    const editor = await openQuizEditor(quizOf(question('q-1')), { [PUT]: quizOf(question('q-1')) });
    const cases: [string, string | RegExp][] = [
      ['', 'Chưa có đáp án.'],
      ['1.234', 'Đáp án "1.234" có nhiều cách hiểu. Hãy viết 1234 hoặc 1,234.'],
      ['2\n1.234', /^Đáp án "1.234" có nhiều cách hiểu\. .* Mỗi dòng là một đáp án đúng riêng\./],
      ['5 cm', 'Đáp án "5 cm" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.'],
    ];
    for (const [text, message] of cases) {
      type(/^Đáp án được chấp nhận/, text);
      fireEvent.click(button('Lưu quiz'));
      expect(box(/^Đáp án được chấp nhận/)).toHaveAccessibleDescription(message);
    }
    expect(editor.puts()).toEqual([]);
    expect(findProblems(toQuizForm(quizOf(question('q', { type: 'TypedAnswer', answers: ['1.234'] }))))).toEqual([]);
  });

  it('reminds that every line is an answer of its own, and is saved all the same', async () => {
    const editor = await openQuizEditor(quizOf(question('q-1', { type: 'TypedAnswer', answers: ['2', '-2'] })), { [PUT]: quizOf(question('q-1')) });
    const reminder = 'Mỗi dòng là một đáp án đúng riêng. Nếu phải trả lời đủ các số thì viết chung một dòng: 2; -2. Phân số viết liền: 1/2.';
    expect(box(/^Đáp án được chấp nhận/)).not.toHaveAccessibleDescription();
    fireEvent.change(screen.getByRole('combobox', { name: 'Loại câu 1' }), { target: { value: 'NumberAnswer' } });
    expect(box(/^Đáp án được chấp nhận/)).toHaveAccessibleDescription(reminder);
    expect(box(/^Đáp án được chấp nhận/)).not.toHaveAttribute('aria-invalid');
    fireEvent.click(button('Lưu quiz'));
    await waitFor(() => expect(editor.puts()[0].questions[0]).toMatchObject({ type: 'NumberAnswer', answers: ['2', '-2'] }));
  });

  it('does not remind of lines when there is one answer', async () => {
    await openQuizEditor(quizOf(question('q-1', { answers: ['2; -2'] })));
    type(/^Đáp án được chấp nhận/, '2; -2\n \n');
    expect(box(/^Đáp án được chấp nhận/)).not.toHaveAccessibleDescription();
  });

  it('comes back from a draft of the editor', async () => {
    await openQuizEditor(quizOf(question('q-1')));
    type(/^Đáp án được chấp nhận/, '7');
    act(() => void window.dispatchEvent(new Event('pagehide')));
    cleanup();
    openApp('/manage/courses/c-1/lessons/l-1/quiz', { [`GET ${QUIZ_API}`]: quizOf(question('q-1')) });
    fireEvent.click(await screen.findByRole('button', { name: 'Soạn tiếp' }));
    expect(screen.getByRole('combobox', { name: 'Loại câu 1' })).toHaveValue('NumberAnswer');
    expect(box(/^Đáp án được chấp nhận/)).toHaveValue('7');
  });

  it('goes through the draft unchanged', () => {
    const quiz = quizOf(question('q-1', { answers: ['2;3', '-1/2'] }));
    expect(toQuizInput(toQuizForm(quiz), 1, true).questions[0]).toMatchObject({ type: 'NumberAnswer', options: [], answers: ['2;3', '-1/2'] });
  });

  it('shows its answers as plain text in an attempt and in the statistics', () => {
    const attempt = render(
      <AttemptQuestions
        isOwn={false} language={null}
        questions={[{ id: 'a', state: 'wrong', prompt: '$x^2$', givenAnswer: '1.234', correctAnswers: ['1/2'], options: [] }]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Câu 1, sai' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Đã trả lời: 1.234Đáp án đúng: 1/2');
    expect(screen.getByRole('dialog').querySelector('math')).not.toBeNull();
    attempt.unmount();

    const stats: QuestionStats = {
      id: 'q', type: 'NumberAnswer', prompt: 'Half', answers: ['1/2'], explanation: null, audioText: null, wordText: null, passageId: null,
      answeredLearners: 3, wrongLearners: 3, blankLearners: 0, wrongPercent: 100, options: [], unmatchedLearners: 0,
      wrongAnswers: [{ text: '0,3', learners: 2 }], hasEditedAnswers: false,
    } as QuestionStats;
    const Stats = () => (
      <QuizQuestionStats quiz={{ language: null, passages: [], questions: [stats] } as unknown as ClassQuiz} openQuestion={useOpenQuestion()} />
    );
    render(<Stats />);
    fireEvent.click(screen.getByRole('button', { name: /^Câu 1/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Đáp án đúng: 1/2');
    expect(screen.getByRole('dialog')).toHaveTextContent('0,3');
    expect(screen.getByRole('dialog')).toHaveTextContent('Câu trả lời sai khác');
  });
});

describe('Formulas in the editor', () => {
  it('a broken one is reported at its field, and saved all the same', async () => {
    const editor = await openQuizEditor(quizOf(question('q-1')), { [PUT]: quizOf(question('q-1')) });
    type('Câu hỏi', 'Tính $\\frac{1}{$');
    expect(box('Câu hỏi')).toHaveAccessibleDescription('Công thức "\\frac{1}{" viết chưa đúng, người học sẽ thấy nguyên mã.');
    expect(box('Câu hỏi')).not.toHaveAttribute('aria-invalid');
    fireEvent.click(button('Lưu quiz'));
    await waitFor(() => expect(editor.puts()[0].questions[0].prompt).toBe('Tính $\\frac{1}{$'));
  });

  it('has a row of buttons for a course without a language, or once there is a formula, and then for good', async () => {
    await openQuizEditor(quizOf(question('q-1', { type: 'TypedAnswer' })));
    expect(toolbar()).not.toBeInTheDocument();
    type('Câu hỏi', 'Tính $x$');
    expect(toolbar()).toBeInTheDocument();
    type('Câu hỏi', 'Tính');
    expect(toolbar()).toBeInTheDocument();
  });

  it('puts a formula where the cursor is, in the field that was used last', async () => {
    await openQuizEditor(quizOf(question('q-1', { type: 'SingleChoice', options: ['$a$', 'b'], answers: ['b'] })), mathsCourse);
    const user = userEvent.setup();
    // Nothing has been used yet: the question itself.
    fireEvent.click(button('Phân số'));
    expect(box('Câu hỏi')).toHaveValue('Prompt q-1 $\\frac{}{}$');

    const option = box('Câu 1: lựa chọn 1');
    await user.click(option);
    option.setSelectionRange(2, 2);
    // Another field that takes no formula does not count.
    act(() => screen.getByRole('combobox', { name: 'Loại câu 1' }).focus());
    await user.click(button('Căn'));
    expect(option).toHaveValue('$a\\sqrt{}$');
    expect(option).toHaveFocus();
    await user.keyboard('2');
    expect(option).toHaveValue('$a\\sqrt{2}$');
  });

  it('does not put in a formula that would be cut off', async () => {
    await openQuizEditor(quizOf(question('q-1', { prompt: 'a'.repeat(995) })), mathsCourse);
    fireEvent.click(button('Phân số'));
    expect(box('Câu hỏi')).toHaveValue('a'.repeat(995));
    expect(screen.getByText(/chỉ nhận tối đa 1000 ký tự/)).toBeInTheDocument();
  });

  it('says why nothing was put in, until the text changes', async () => {
    await openQuizEditor(quizOf(question('q-1', { prompt: 'Giá $5 và ' })), mathsCourse);
    fireEvent.click(button('Phân số'));
    expect(box('Câu hỏi')).toHaveValue('Giá $5 và ');
    expect(screen.getByText(/Nếu là giá tiền thì viết \\\$/)).toBeInTheDocument();
    // As a browser tells it: fireEvent.change sends no input event.
    fireEvent.input(box('Câu hỏi'), { target: { value: 'Giá \\$5 và ' } });
    expect(screen.queryByText(/Nếu là giá tiền thì viết/)).not.toBeInTheDocument();
    fireEvent.click(button('Phân số'));
    expect(box('Câu hỏi')).toHaveValue('Giá \\$5 và $\\frac{}{}$');
  });

  it('closes a formula, and changes only what is selected', async () => {
    await openQuizEditor(quizOf(question('q-1', { prompt: '$2 + ' })), mathsCourse);
    fireEvent.click(button('Phân số'));
    const field = box('Câu hỏi');
    expect(field).toHaveValue('$2 + \\frac{}{}$');
    expect(field.selectionStart).toBe('$2 + \\frac{'.length);
    type('Câu hỏi', 'Cho $a$ = 1');
    act(() => field.focus());
    field.setSelectionRange(4, 7);
    fireEvent.click(button('Căn'));
    expect(field).toHaveValue('Cho $\\sqrt{a}$ = 1');
  });

  it('is one tab stop, with arrow keys', async () => {
    await openQuizEditor(quizOf(question('q-1')), mathsCourse);
    const buttons = within(toolbar()!).getAllByRole('button');
    expect(buttons).toHaveLength(15);
    act(() => buttons[0].focus());
    fireEvent.keyDown(buttons[0], { key: 'ArrowRight' });
    expect(buttons[1]).toHaveFocus();
    fireEvent.keyDown(buttons[1], { key: 'End' });
    expect(buttons[14]).toHaveFocus();
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[14]]);
    expect(openedRow()).toContain('Câu 1');
  });
});

it('a formula typed in a Word file is kept as it is, as a typed answer', () => {
  const run = (text: string) => ({ text, bold: false, underline: false, color: '', highlight: '' });
  const paragraph = (text: string) => ({ label: null, runs: [run(text)], cell: null, notes: [] });
  const { questions } = readExamText([paragraph('Câu 1. Tính $\\frac{1}{2} + 1$'), paragraph('Đáp án: 1,5')]);
  expect(questions).toMatchObject([{ type: 'TypedAnswer', prompt: 'Tính $\\frac{1}{2} + 1$', answers: ['1,5'] }]);
  expect(toQuestionDraft({ ...questions[0], audioText: null, wordText: null }, 1).prompt).toContain('$\\frac{1}{2} + 1$');
});

it('leaves the lesson address alone for a course with a language', async () => {
  openApp(LESSON_URL.replace('quiz', 'words'), { 'GET /api/lessons/l-1': lessonWith([]) });
  expect(await screen.findByText('Bài này chưa có từ vựng.')).toBeInTheDocument();
});
