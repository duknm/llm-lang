// LỊCH SỬ THAY ĐỔI
// 2026-12-29: chỗ kết thúc đề, nhiều mã đề, hướng của bảng đáp án, đánh dấu không rõ, thời gian đọc
// 2026-12-29: đáp án cả đề của đề đánh số trần, đáp án một phần dưới câu tự luận, "Đáp án: 2.B" dưới câu 2
// 2026-12-29: thêm test cho đáp án cùng dòng với tiêu đề, bảng nhiều mã đề, nhãn kiểu Trung Quốc
// 2026-12-28: tạo file

import { describe, expect, it } from 'vitest';
import type { Paragraph, Run } from '@/lib/docxFile';
import { readExamText } from '@/lib/examText';
import { NO_ANSWER } from '@/lib/importedExam';

/** "{b|A.} go": b bold, u underlined, r red, x blue, h highlighted; "#A.# go" is an automatic number. */
function p(source: string, more: Partial<Paragraph> = {}): Paragraph {
  const [, label, content] = /^(?:#([^#]*)#\s?)?([\s\S]*)$/.exec(source)!;
  const toRun = (text: string, style = ''): Run => ({
    text,
    bold: style.includes('b'),
    underline: style.includes('u'),
    color: style.includes('r') ? 'FF0000' : style.includes('x') ? '0000FF' : '',
    highlight: style.includes('h') ? 'yellow' : '',
  });
  const runs = [...content.matchAll(/\{([a-z]+)\|([^}]*)\}|[^{]+/g)].map(([all, style, text]) =>
    style ? toRun(text, style) : toRun(all)
  );
  return { label: label ? toRun(label) : null, runs, cell: null, notes: [], ...more };
}
const read = (...sources: (string | Paragraph)[]) => readExamText(sources.map((s) => (typeof s === 'string' ? p(s) : s)));
const table = (id: number, rows: string[][]) =>
  rows.flatMap((cells, row) => cells.map((text, column) => p(text, { cell: { table: id, row, column } })));
const ABCD = 'A. go\tB. goes\tC. going\tD. gone';

describe('questions', () => {
  it.each(['Câu 1.', 'Câu 1:', 'Bài 1.', 'Question 1.', '1.', '1)', '#Câu 1:#', '#1.#', '{b|Câu 1.}'])('starts at "%s"', (label) => {
    const { questions, unreadable } = read(`${label} She ____ home.`, ABCD);
    expect(unreadable).toEqual([]);
    expect(questions).toMatchObject([{ place: 'Câu 1', prompt: 'She ____ home.', options: ['go', 'goes', 'going', 'gone'] }]);
  });

  it('without options has its answer typed', () => {
    const { questions } = read('Câu 1. It is a pity I cannot swim.', '→ I wish ____', 'Đáp án: I could swim; I were able to swim');
    expect(questions).toMatchObject([
      { type: 'TypedAnswer', prompt: 'It is a pity I cannot swim.\n→ I wish ____', answers: ['I could swim', 'I were able to swim'] },
    ]);
  });

  it('does not take numbers in the text for questions when questions are called "Câu"', () => {
    const { questions } = read('Câu 1. Which is right?', '1. He is.', '2. He are.', 'A. 1\tB. 2', 'Câu 2. Next?', ABCD);
    expect(questions.map(({ prompt }) => prompt)).toEqual(['Which is right?\n1. He is.\n2. He are.', 'Next?']);
  });

  it('only counts bare numbers in order', () => {
    const { questions } = read('1. The year?', '28. It was cold.', 'A. x\tB. y', '2. Next?', ABCD);
    expect(questions.map(({ prompt }) => prompt)).toEqual(['The year?\n28. It was cold.', 'Next?']);
  });

  it('takes a numbered list inside a question back when the count goes on after it', () => {
    const { questions } = read('1. x?', ABCD, '2. y?', ABCD, '3. Put in order:', '1. first', '2. second', '4. z?', ABCD);
    expect(questions.map(({ prompt }) => prompt)).toEqual(['x?', 'y?', 'Put in order:\n1. first\n2. second', 'z?']);
  });

  it('"Bài 1" above numbered questions is their instruction', () => {
    const { questions } = read('Bài 1: Chia động từ', '1. He (go) home.', '2. I (be) here.', 'Bài 2: Viết lại câu', '1. abc');
    expect(questions.map(({ prompt }) => prompt)).toEqual([
      'Chia động từ\nHe (go) home.', 'Chia động từ\nI (be) here.', 'Viết lại câu\nabc',
    ]);
  });

  it('says when a number is missing', () => {
    expect(read('Câu 6. x', ABCD, 'Câu 8. y', ABCD).questions[0].issues).toContainEqual(expect.stringMatching(/nhảy tới 8/));
  });

  it('ends at HẾT, headings and instructions', () => {
    const { questions, unused } = read(
      'PHẦN I. TRẮC NGHIỆM', 'Câu 1. x', 'A. a', 'B. b', 'Part 2.', 'Câu 2. y', 'A. c', 'B. d', 'II. WRITING', 'Câu 3. z',
      '------ HẾT ------', 'Cán bộ coi thi không giải thích gì thêm.'
    );
    expect(questions.map(({ prompt, options }) => [prompt, ...options])).toEqual([['x', 'a', 'b'], ['y', 'c', 'd'], ['z']]);
    expect(unused.map(({ text }) => text)).toEqual([
      'PHẦN I. TRẮC NGHIỆM', 'Part 2.', 'II. WRITING', 'Cán bộ coi thi không giải thích gì thêm.',
    ]);
    expect(questions.flatMap(({ issues }) => issues.filter((issue) => issue !== NO_ANSWER))).toEqual([]);
  });

  it('lists text that belongs to nothing, and says so at the question before it', () => {
    const { questions, unused } = read('Trường THCS', 'Câu 1. x', ABCD, 'Chúc các em may mắn', 'Câu 2. y', ABCD);
    expect(unused).toEqual([{ place: 'Đầu file', text: 'Trường THCS' }, { place: 'Sau câu 1', text: 'Chúc các em may mắn' }]);
    expect(questions[0].issues).toContainEqual(expect.stringMatching(/không biết thuộc về đâu/));
    expect(questions[0].options[3]).toBe('gone');
  });

  it('reports pictures and formulas at their question', () => {
    const { questions, unreadable } = read(p('Câu 1. x', { notes: ['image'] }), p(ABCD, { notes: ['formula'] }), p('Câu 2.', { notes: ['image'] }));
    expect(questions[0].issues.slice(0, 2)).toEqual([expect.stringMatching(/ảnh/), expect.stringMatching(/công thức/)]);
    expect(unreadable).toEqual([{ place: 'Câu 2', text: 'Câu 2.', reason: expect.stringMatching(/chỉ có ảnh/) }]);
  });
});

describe('options', () => {
  const options = (...lines: (string | Paragraph)[]) => read('Câu 1. x?', ...lines).questions[0]?.options;

  it('may stand in lines, in one line, in brackets, with automatic letters or in a table', () => {
    const expected = ['go', 'goes', 'going', 'gone'];
    expect(options('A. go', 'B. goes', 'C. going', 'D. gone')).toEqual(expected);
    expect(options('A. go B. goes C. going D. gone')).toEqual(expected);
    expect(options('A) go  B) goes', 'C) going  D) gone')).toEqual(expected);
    expect(options('(A) go\t(B) goes\t(C) going\t(D) gone')).toEqual(expected);
    expect(options('#A.# go', '#B.# goes', '#C.# going', '#D.# gone')).toEqual(expected);
    expect(options(...table(0, [['A. go', 'B. goes'], ['C. going', 'D. gone']]))).toEqual(expected);
    expect(options(...table(0, [['A.', 'go', 'B.', 'goes'], ['C.', 'going', 'D.', 'gone']]))).toEqual(expected);
    expect(options('A. go\nB. goes\nC. going\nD. gone')).toEqual(expected);
  });

  it('are not found in a sentence', () => {
    const { questions } = read('Câu 1. We need vitamin A. It is in carrots.', 'Câu 2. Take vitamin A. or', 'A. vitamin B. now', 'B. vitamin K. now');
    expect(questions[0]).toMatchObject({ type: 'TypedAnswer', prompt: 'We need vitamin A. It is in carrots.' });
    expect(questions[1]).toMatchObject({ prompt: 'Take vitamin A. or', options: ['vitamin B. now', 'vitamin K. now'] });
  });

  it('are not places marked in a sentence, nor a time of day', () => {
    const { questions } = read('Câu 1. The boys (A) is (B) playing (C) here.', 'Câu 2. From 9 A.M. to the year 5 B.C. it rained.');
    expect(questions.map(({ type, options }) => [type, options])).toEqual(Array(2).fill(['TypedAnswer', []]));
  });

  it.each([
    ['only one', ['A. go'], /một lựa chọn/],
    ['a letter left out', ['A. a', 'B. b', 'D. d'], /thứ tự/],
    ['columns read in the wrong order', ['A. a\tC. c', 'B. b\tD. d'], /thứ tự/],
    ['a letter that may be part of the text', ['A. vitamin B', 'B. vitamin C. now'], /Không rõ "C\."/],
    ['no A', ['B. b', 'C. c'], /lựa chọn A/],
    ['more than six', ['A. a', 'B. b', 'C. c', 'D. d', 'E. e', 'F. f', 'G. g'], /tối đa 6/],
  ])('that cannot be used: %s', (_, lines, reason) => {
    const exam = read('Câu 1. x?', ...lines);
    expect(exam.questions).toEqual([]);
    expect(exam.unreadable).toEqual([{ place: 'Câu 1', text: ['Câu 1. x?', ...lines].join('\n').replace(/\t/g, ' '), reason: expect.stringMatching(reason) }]);
  });

  it('says when they are written in small letters or are the same', () => {
    expect(read('Câu 1. x', 'a. go', 'b. goes').questions[0].issues[0]).toMatch(/chữ thường/);
    expect(read('Câu 1. x', 'A. go', 'B. go').questions[0].issues).toContain('Có hai lựa chọn giống nhau.');
  });
});

describe('a marked answer', () => {
  const answerOf = (...lines: string[]) => {
    const { answers, answerSource, issues } = read('Câu 1. x', ...lines).questions[0];
    return [answers[0] ?? null, answerSource ?? issues[0]];
  };

  it.each([
    ['colour', 'A. a\tB. {r|b}\tC. c', 'màu chữ'],
    ['colour of the letter only', 'A. a\t{r|B.} b\tC. c', 'màu chữ'],
    ['colour among letters that are all blue', '{x|A.} a\t{r|B.} b\t{x|C.} c', 'màu chữ'],
    ['highlight', 'A. a\t{h|B. b}\tC. c', 'tô nền'],
    ['bold', '{b|A.} a\t{b|B. b}\t{b|C.} c', 'chữ đậm'],
    ['underlined letter', 'A. a\t{u|B}. b\tC. c', 'gạch chân chữ cái'],
    ['star', 'A. a\t*B. b\tC. c', 'dấu *'],
    ['one of two', 'A. a\t{r|B. b}', 'màu chữ'],
  ])('by %s', (_, line, source) => expect(answerOf(line)).toEqual(['b', source]));

  it('is not part of the text', () => {
    expect(answerOf('A. a\t{u|B. b}\tC. c')).toEqual(['b', 'gạch chân chữ cái']);
    expect(read('Câu 1. x', 'A. a\t{b|B. b}').questions[0].options).toEqual(['a', 'b']);
  });

  it.each([
    ['all letters are bold', '{b|A.} a\t{b|B.} b\t{b|C.} c', NO_ANSWER],
    ['two are marked', 'A. a\t{r|B. b}\t{r|C. c}\tD. d', 'Có hơn một lựa chọn được đánh dấu.'],
    ['all but one are marked', '{r|A. a}\t{r|B. b}\tC. c\t{r|D. d}', 'Có hơn một lựa chọn được đánh dấu.'],
    ['letter and text point at two options', 'A. a\t{r|B.} b\tC. {r|c}', 'Đáp án trái nhau: màu chữ chỉ B, màu chữ chỉ C.'],
    ['two kinds point at two options', 'A. a\t{h|B. b}\t{r|C. c}', expect.stringMatching(/trái nhau/)],
    ['only a part is coloured', 'A. a\tB. b {r|bb}\tC. c', expect.stringMatching(/không rõ/)],
    ['a text is underlined without its letter', 'A. a\tB. {u|b}\tC. c', expect.stringMatching(/không rõ/)],
  ])('is not guessed when %s', (_, line, issue) => expect(answerOf(line)).toEqual([null, issue]));

  it('in bold needs the other questions to do the same', () => {
    const { questions } = read('{b|Câu 1. A.} a\tB. b\tC. c', 'Câu 2. x', ABCD, 'Câu 3. y', ABCD);
    expect(questions[0].answers).toEqual([]);
    expect(questions[0].issues[0]).toMatch(/^Có một lựa chọn in đậm/);
  });

  it('does not make a colour in the question an answer', () => {
    expect(read('{x|Câu 1.} He {r|goes} home.').questions[0].issues[0]).toMatch(/bị lộ/);
    expect(read('{x|Câu 1.} He ____ home.', ABCD).questions[0].issues).toEqual([NO_ANSWER]);
    expect(read('{x|Câu 1. He ____ home.}', ABCD).questions[0].issues).toEqual([NO_ANSWER]);
  });
});

describe('the answer key', () => {
  const exam = ['Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'Câu 3. (go) z'];
  const answers = (...key: (string | Paragraph)[]) => read(...exam, ...key).questions.map((q) => q.answers.join('+'));

  it.each<[string, (string | Paragraph)[]]>([
    ['pairs', ['HẾT', '1.A 2.B', 'ĐÁP ÁN', '3. went']],
    ['pairs with dashes', ['BẢNG ĐÁP ÁN', '1-A, 2-B', '3. went']],
    ['a row of numbers and a row of letters', ['ĐÁP ÁN', ...table(1, [['1', '2'], ['A', 'B']]), '3. went']],
    ['named rows', ['ĐÁP ÁN', ...table(1, [['Câu', '1', '2', '3'], ['Đáp án', 'A', 'B', 'went']])]],
    ['a pair in each cell', ['ĐÁP ÁN', ...table(1, [['1. A', '2. B', '3. went']])]],
    ['numbers and answers side by side', ['ANSWER KEY', ...table(1, [['Câu', 'Đáp án'], ['1', 'A'], ['2', 'B'], ['3', 'went']])]],
    ['one line each', ['ĐÁP ÁN', 'Câu 1: A', 'Câu 2: B. goes', 'Câu 3: went']],
    ['the text of the option', ['ĐÁP ÁN', '1. go', '2. goes', '3. went']],
    ['several in a line', ['ĐÁP ÁN', '1. go\t2. goes\t3. went']],
  ])('as %s', (_, key) => expect(answers(...key)).toEqual(['go', 'goes', 'went']));

  it('is found without a title only as a line of three or more pairs', () => {
    expect(read('Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'Câu 3. z', ABCD, '1.A 2.B 3.C').questions.map((q) => q.answers[0])).toEqual([
      'go', 'goes', 'going',
    ]);
  });

  it('has several accepted answers, but does not cut a transcription', () => {
    const { questions } = read('Câu 1. x', 'Câu 2. y', 'Câu 3. z', 'ĐÁP ÁN', '1. have lived / ’ve lived', '2. a; b', '3. /siːt/');
    expect(questions.map((q) => q.answers)).toEqual([['have lived', '’ve lived'], ['a', 'b'], ['/siːt/']]);
  });

  it('that disagrees with a mark or with itself leaves the question open', () => {
    const marked = read('Câu 1. x', 'A. a\t{r|B. b}', 'ĐÁP ÁN', '1.A').questions[0];
    expect([marked.answers, marked.issues[0]]).toEqual([[], 'Đáp án trái nhau: bảng đáp án chỉ A, màu chữ chỉ B.']);
    expect(read('Câu 1. x', ABCD, 'Đáp án: B', 'HẾT', '1.A 1.C').questions[0].answers).toEqual([]);
    expect(read('Câu 1. x', 'Đáp án: went', 'ĐÁP ÁN', '1. gone').questions[0].answers).toEqual([]);
    expect(read('Câu 1. x', 'A. a\t{r|B. b}', 'ĐÁP ÁN', '1.B').questions[0]).toMatchObject({
      answers: ['b'], answerSource: 'bảng đáp án, màu chữ', issues: [],
    });
  });

  it('with an answer outside the options is not used', () => {
    const { answers: none, issues } = read('Câu 1. x', 'A. a\tB. b\tC. c', 'ĐÁP ÁN', '1.D').questions[0];
    expect([none, issues[0]]).toEqual([[], 'Đáp án ghi trong file không có trong các lựa chọn của câu.']);
  });

  it('with a letter for a question without options points at options that were missed', () => {
    const { answers: none, issues } = read('Câu 1. x', 'ĐÁP ÁN', '1.B').questions[0];
    expect([none, issues[0]]).toEqual([[], expect.stringMatching(/không đọc được lựa chọn nào/)]);
  });

  const parts = ['PHẦN I', 'Câu 1. x', ABCD, 'PHẦN II', 'Câu 1. y', ABCD];
  it('is not used for numbers that repeat, unless it names the parts too', () => {
    const { questions } = read(...parts, 'ĐÁP ÁN', '1.A');
    expect(questions.map((q) => [q.place, q.answers.length])).toEqual([['Câu 1 (PHẦN I)', 0], ['Câu 1 (PHẦN II)', 0]]);
    expect(questions[0].issues[0]).toMatch(/bị lặp/);
    expect(read(...parts, 'ĐÁP ÁN', 'Phần 1', '1.A', 'Phần 2', '1.B').questions.map((q) => q.answers[0])).toEqual(['go', 'goes']);
  });

  it('says when it has a question that was not read', () => {
    expect(read('Câu 1. x', ABCD, 'HẾT', '1.A 2.B').notes).toEqual([expect.stringMatching(/có câu 2 nhưng/)]);
  });
});

describe('explanations', () => {
  it.each(['Giải thích:', 'Lời giải:', 'Hướng dẫn giải:', 'Giải thích chi tiết:'])('after "%s" below the question', (label) => {
    const { questions, unused } = read('Câu 1. x', ABCD, 'Đáp án: B', `${label} vì chủ ngữ`, 'số ít.', 'Câu 2. y', ABCD);
    expect(questions[0]).toMatchObject({ answers: ['goes'], explanation: 'vì chủ ngữ\nsố ít.' });
    expect([questions.length, unused]).toEqual([2, []]);
  });

  it('may stand below a title of their own under each question', () => {
    const { questions } = read('Câu 1. x', ABCD, 'Lời giải', 'Chọn B', 'Vì thế.', 'Câu 2. y', ABCD, 'Lời giải', 'Chọn C');
    expect(questions.map((q) => [q.answers[0], q.explanation])).toEqual([['goes', 'Chọn B\nVì thế.'], ['going', 'Chọn C']]);
  });

  it('in a part of their own are not new questions', () => {
    const { questions, notes } = read(
      'Câu 1. x', ABCD, 'Câu 2. (go)', 'HẾT', '1.A', 'LỜI GIẢI CHI TIẾT', 'Câu 1. A. Vì thế.', 'Thêm nữa.', 'Câu 2: Thì quá khứ.', 'Đáp án: went'
    );
    expect(questions.map((q) => [q.answers[0], q.explanation])).toEqual([['go', 'Vì thế.\nThêm nữa.'], ['went', 'Thì quá khứ.']]);
    expect(notes).toEqual([]);
  });

  it('may print the whole question again', () => {
    const { questions, notes, unused } = read(
      'Choose the best answer.', 'Câu 1. He ____ home.', ABCD, 'Câu 2. (go) y', 'HẾT', 'LỜI GIẢI', 'Choose the best answer.',
      'Câu 1. He ____ home.', 'A. go\t{r|B. goes}\tC. going\tD. gone', 'Lời giải', 'Chủ ngữ số ít.', 'Chọn B', 'Câu 2. (go) y', 'Đáp án: went'
    );
    expect(questions.map((q) => [q.answers[0], q.explanation])).toEqual([['goes', 'Chủ ngữ số ít.\nChọn B'], ['went', '']]);
    expect([notes, unused]).toEqual([[], []]);
  });

  it('are told apart from another exam', () => {
    const { questions, notes } = read('Câu 1. x', ABCD, 'HẾT', 'MÃ ĐỀ 102', 'Câu 1. y', 'A. on\tB. in');
    expect(questions.map((q) => q.answers)).toEqual([[]]);
    expect(notes).toEqual([expect.stringMatching(/1 câu có nội dung khác.*tách mỗi đề/)]);
  });
});

describe('underlined and bold text', () => {
  it('stays in the text, without the spaces around it', () => {
    const { questions } = read('Câu 1. The {u| easy }test is {b|not} hard.', 'A. s{u|ea}t\tB. br{u|ea}d');
    expect(questions[0]).toMatchObject({ prompt: 'The [u]easy[/u] test is [b]not[/b] hard.', options: ['s[u]ea[/u]t', 'br[u]ea[/u]d'] });
  });

  it('is left out when all of the question is bold', () => {
    expect(read('{b|Câu 1. He ____ home.}', ABCD).questions[0].prompt).toBe('He ____ home.');
  });

  it('makes a blank of underlined spaces', () => {
    expect(read('Câu 1. He {u|      } home.', ABCD).questions[0].prompt).toBe('He ______ home.');
  });

  it('is missed when the question speaks of it', () => {
    const lead = 'Mark the letter A, B, C or D to indicate the word whose underlined part differs.';
    const { questions } = read(lead, 'Câu 1. A. seat\tB. bread', 'Câu 2. A. s{u|ea}t\tB. br{u|ea}d', 'Câu 3. Từ gạch chân là gì?');
    expect(questions.map((q) => q.issues.some((issue) => /không thấy chữ nào được gạch chân/.test(issue)))).toEqual([true, false, true]);
  });

  it('says when the file itself has "[u]"', () => {
    const { prompt, issues } = read('Câu 1. s[u]ea[/u]t', ABCD).questions[0];
    expect([prompt, issues[0]]).toEqual(['s[u]ea[/u]t', expect.stringMatching(/có sẵn chữ \[u\]/)]);
  });
});

describe('groups of questions', () => {
  it('puts the instruction in front of each question, up to the last one it names', () => {
    const { questions } = read('Choose the best answer from 1 to 2.', 'Câu 1. A. a\tB. b', 'Câu 2. x', ABCD, 'Câu 3. y', ABCD);
    expect(questions.map(({ prompt }) => prompt)).toEqual([
      'Choose the best answer from 1 to 2.', 'Choose the best answer from 1 to 2.\nx', 'y',
    ]);
  });

  it('finds the instruction behind a number', () => {
    expect(read('I. Choose the best answer.', 'Câu 1. x', ABCD).questions[0].prompt).toBe('Choose the best answer.\nx');
  });

  it('says when something stands between the instruction and the question', () => {
    const { questions, unused } = read('Fill in the blanks.', 'go / come / take', 'Câu 1. He ____.');
    expect(questions[0].issues[0]).toMatch(/Giữa câu dẫn/);
    expect(unused[0].text).toBe('go / come / take');
  });

  const passage = (lead: string) =>
    read(lead, 'One (2) ____ day.', 'Choose life, she said.', 'Câu 1. Who?', ABCD, 'Câu 2.', ABCD, 'Câu 3. Next?', ABCD);

  it('gives a passage the questions it names', () => {
    const lead = 'Read the following passage and mark the letter for questions from 1 to 2.';
    const { questions, passages } = passage(lead);
    expect(passages).toEqual([{ lead, title: '', content: 'One (2) ____ day.\n\nChoose life, she said.', source: '' }]);
    expect(questions.map((q) => [q.passage, q.prompt])).toEqual([
      [0, 'Who?'], [0, 'Chọn đáp án đúng cho chỗ trống (2) trong bài đọc.'], [null, 'Next?'],
    ]);
    expect(questions.flatMap((q) => q.issues)).toEqual([NO_ANSWER, NO_ANSWER, NO_ANSWER]);
  });

  it('says when the passage names no questions, or others than there are', () => {
    const unnamed = passage('Đọc đoạn văn sau và trả lời câu hỏi.');
    expect(unnamed.questions.map((q) => q.passage)).toEqual([0, 0, 0]);
    expect(unnamed.questions[0].issues[0]).toMatch(/không ghi bài đọc dùng cho những câu nào/);
    expect(passage('Read the passage, questions 1 to 5.').questions[0].issues[0]).toMatch(/ghi câu 1 đến 5, nhưng web đọc được câu 1, 2, 3/);
  });

  it('says when a passage or its gap is missing', () => {
    const { questions, passages } = read('Read the following passage. Questions 1-2.', p('', { notes: ['image'] }), 'Câu 1. Who?', ABCD, 'Câu 2. What?', ABCD);
    expect(passages).toEqual([]);
    expect(questions.map((q) => [q.passage, q.issues[0]])).toEqual(Array(2).fill([null, expect.stringMatching(/không đọc được bài đọc/)]));
    expect(read('Read the text. Questions 1 to 1.', 'No gap.', 'Câu 1.', ABCD).questions[0].issues[0]).toMatch(/Không thấy chỗ trống \(1\)/);
  });
});

describe('limits', () => {
  it('reports what is too long and cuts nothing', () => {
    const long = (length: number) => 'x'.repeat(length);
    const { questions, passages } = read(
      'Read the text. Questions 1 to 1.', long(10_001), `Câu 1. ${long(1001)}`, `A. ${long(301)}`, 'B. b', `Giải thích: ${long(2001)}`,
      'Câu 2. y', `Đáp án: ${Array.from({ length: 11 }, (_, i) => `w${i}`).join(';')}`
    );
    expect(questions[0].issues).toEqual([
      expect.stringMatching(/Câu hỏi dài 1001/), expect.stringMatching(/lựa chọn dài quá 300/), expect.stringMatching(/Giải thích dài 2001/),
      expect.stringMatching(/Bài đọc dài 10001/), NO_ANSWER,
    ]);
    expect(questions[1].issues).toEqual(['Có 11 đáp án, tối đa 10.']);
    expect([questions[0].prompt.length, passages[0].content.length]).toEqual([1001, 10_001]);
  });

  it('has one message for a file with several exams', () => {
    const exam = Array.from({ length: 40 }, (_, i) => [`Câu ${i + 1}. x`, ABCD]).flat();
    const { problem, questions } = read(...exam, ...exam, ...exam);
    expect(problem).toMatch(/có 120 câu.*tách mỗi đề thành một file/);
    expect(questions.flatMap(({ issues }) => issues)).toEqual([]);
  });
});

describe('answers in the line of a title', () => {
  const exam = ['Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'Câu 3. z', ABCD];
  const firsts = (...lines: (string | Paragraph)[]) => read(...lines).questions.map((q) => q.answers[0] ?? null);

  it.each([
    'Answer key: 1.A 2.B 3.C',
    'Bảng đáp án: 1A, 2B, 3C',
    'Bảng đáp án 1A 2B 3C',
    'Đáp án đề 101: 1.A 2.B 3.C',
    'ĐÁP ÁN: 1.A 2.B 3.C',
    'Key: 1.A 2.B 3.C',
    '答案：1.A 2.B 3.C',
    'I. 1.A 2.B 3.C',
  ])('are read: %s', (line) => {
    const { questions, unused, notes } = read(...exam, line);
    expect(questions.map((q) => [q.answers[0], q.answerSource, q.issues])).toEqual(
      ['go', 'goes', 'going'].map((answer) => [answer, 'bảng đáp án', []])
    );
    expect([unused, notes]).toEqual([[], []]);
  });

  it('may be only two, typed, or longer than a title', () => {
    expect(firsts('Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'Key: 1.C 2.A')).toEqual(['going', 'go']);
    expect(firsts('Câu 1. x', 'Câu 2. y', 'Answer key: 1. went', '2. gone')).toEqual(['went', 'gone']);
    const many = Array.from({ length: 40 }, (_, i) => i + 1);
    const long = read(...many.flatMap((n) => [`Câu ${n}. x`, ABCD]), `Answer key: ${many.map((n) => `${n}. B`).join(' ')}`);
    expect(long.questions.every((q) => q.answers[0] === 'goes')).toBe(true);
  });

  it('are shown when they cannot be read', () => {
    const { questions, unused } = read(...exam, 'Answer key: see page 2');
    expect(questions.map((q) => q.answers)).toEqual([[], [], []]);
    expect(unused).toEqual([{ place: 'Sau câu 3', text: 'Answer key: see page 2' }]);
  });

  it('are still the answer of one question below that question', () => {
    expect(read('Câu 1. x', ABCD, 'Đáp án: B', 'Câu 2. y', ABCD, 'Đáp án: C').questions.map((q) => [q.answers[0], q.answerSource])).toEqual([
      ['goes', 'dòng đáp án'], ['going', 'dòng đáp án'],
    ]);
  });

  it('are not a key when they match the items of the question above', () => {
    const { questions } = read(...exam, 'Câu 4. Nối: 1. cat 2. dog 3. pig', 'Đáp án: 1-C, 2-A, 3-B');
    expect(questions.map((q) => q.answers)).toEqual([[], [], [], ['1-C, 2-A, 3-B']]);
    const middle = read('Câu 1. Nối: 1. cat 2. dog', 'Đáp án: 1-C, 2-A', 'Câu 2. y', ABCD);
    expect(middle.questions.map((q) => q.answers)).toEqual([['1-C, 2-A'], []]);
    const solved = read(...exam, 'Câu 4. Nối cột.', 'LỜI GIẢI', 'Câu 4. Xem bảng.', 'Đáp án: 1-C, 2-A, 3-B');
    expect(solved.questions.map((q) => q.answers)).toEqual([[], [], [], ['1-C, 2-A, 3-B']]);
  });

  it('do not end the exam when a new part follows', () => {
    const { questions } = read(...exam, 'Key: 1.A 2.B 3.C', 'PHẦN II', 'Câu 1. w', ABCD);
    expect(questions.map((q) => q.prompt)).toEqual(['x', 'y', 'z', 'w']);
  });

  const parts = ['PART 1', 'Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'PART 2', 'Câu 1. z', ABCD, 'Câu 2. w', ABCD];
  it.each([
    ['roman numbers', ['ĐÁP ÁN', 'I. 1.A 2.B', 'II. 1.C 2.D']],
    ['names', ['BẢNG ĐÁP ÁN', 'Part 1: 1.A 2.B', 'Part 2: 1.C 2.D']],
    ['a short title', ['KEY', 'Part 1: 1.A 2.B', 'Part 2: 1.C 2.D']],
    ['the title in the same line', ['Đáp án phần 1: 1.A 2.B', 'Đáp án phần 2: 1.C 2.D']],
  ])('may stand behind the name of their part: %s', (_, key) => {
    const { questions, unused } = read(...parts, ...key);
    expect(questions.map((q) => q.answers[0])).toEqual(['go', 'goes', 'going', 'gone']);
    expect(unused.map(({ text }) => text)).toEqual(['PART 1', 'PART 2']);
  });

  it('do not take "II." for "PART 2" when the exam has a "II." of its own', () => {
    const exam = ['PART 1', 'I. Vocabulary', 'Câu 1. x', ABCD, 'II. Grammar', 'Câu 1. y', ABCD, 'PART 2', 'Câu 1. z', ABCD];
    expect(read(...exam, 'ĐÁP ÁN', 'I. 1.A', 'II. 1.B').questions.map((q) => q.answers)).toEqual([[], [], []]);
  });

  it('are shown with the name of the part when they are something else, unless the exam has that name', () => {
    const named = ['PHẦN I. TRẮC NGHIỆM', ...exam];
    expect(read(...named, 'ĐÁP ÁN', 'Phần 1: Trắc nghiệm', '1.A 2.B 3.C').unused).toHaveLength(1);
    const { questions, unused } = read(...named, 'ĐÁP ÁN', 'Phần I: mỗi câu 0,5 điểm', '1.A 2.B 3.C');
    expect(unused[1].text).toBe('Phần I: mỗi câu 0,5 điểm');
    expect(questions.map((q) => q.answers[0])).toEqual(['go', 'goes', 'going']);
  });

  it.each(['1. A 2. B 3. C (đề 101)', '1.A 2.B 3.C 4', '1. a 2. b 3. c', '1. A\t2. B\t3. C (đề 101)'])(
    'are not guessed when there is more in the line: %s',
    (line) => {
      for (const lines of [['ĐÁP ÁN', line], [`Đáp án: ${line}`]]) {
        const { questions, unused } = read(...exam, ...lines);
        expect(questions.map((q) => [q.answers, q.explanation])).toEqual(Array(3).fill([[], '']));
        expect(unused.map(({ text }) => text)).toEqual([lines[lines.length - 1].replace(/\t/g, ' ')]);
      }
    }
  );

  it('are not guessed behind the number of another exam', () => {
    const { questions, unused } = read(...exam, 'ĐÁP ÁN', 'Đề 101: 1.A 2.B 3.C', 'Đề 102: 1.B 2.C 3.D');
    expect(questions.map((q) => q.answers)).toEqual([[], [], []]);
    expect(unused).toHaveLength(2);
  });

  it('are not those of all questions when they name one', () => {
    const { questions } = read(...exam, 'Câu 4. Nối cột.', 'HẾT', 'Đáp án câu 4: 1-C, 2-A, 3-B');
    expect(questions.map((q) => q.answers)).toEqual([[], [], [], ['1-C, 2-A, 3-B']]);
    const short = read(...exam, 'Câu 4. Nối cột.', 'HẾT', 'Đáp án câu 4: 1-C, 2-A');
    expect(short.questions.map((q) => q.answers)).toEqual([[], [], [], []]);
    expect(short.unused).toHaveLength(1);
  });

  it.each(['1. went 2. gone', '1. A 2. B (đề 101)'])('are not guessed when nothing sets them apart: %s', (line) => {
    for (const key of [['ĐÁP ÁN', line], [`Answer key: ${line}`]]) {
      const { questions, unused } = read('Câu 1. x', 'Câu 2. y', ...key);
      expect(questions.map((q) => [q.answers, q.explanation])).toEqual(Array(2).fill([[], '']));
      expect(unused.map(({ text }) => text)).toEqual([key[key.length - 1]]);
    }
  });

  it('may mix letters and words when tabs set them apart, and may match items', () => {
    const { questions } = read(...exam, 'Câu 4. (go)', 'Câu 5. Nối cột.', 'ĐÁP ÁN', '1. A\t2. B\t3. C\t4. went', '5. 1-C, 2-A, 3-B');
    expect(questions.map((q) => q.answers[0])).toEqual(['go', 'goes', 'going', 'went', '1-C, 2-A, 3-B']);
  });
});

describe('"Đáp án:" with numbers', () => {
  const bare = ['1. one', ABCD, '2. two', ABCD, '3. thr', ABCD];

  it.each(['ĐÁP ÁN: 1.A 2.B 3.C', '答案：1.A 2.B 3.C', 'Key: 1.A 2.B 3.C'])('is the key of an exam numbered "1.": %s', (line) => {
    const { questions, unused } = read(...bare, line);
    expect(questions.map((q) => [q.answers[0], q.issues])).toEqual([['go', []], ['goes', []], ['going', []]]);
    expect(unused).toEqual([]);
  });

  it('may leave the last questions of such an exam out', () => {
    expect(read(...bare, 'ĐÁP ÁN: 1.A 2.B').questions.map((q) => q.answers[0])).toEqual(['go', 'goes', undefined]);
  });

  it('is not the key when a question numbered "4." has its own items', () => {
    for (const items of [['4. Nối: 1. cat 2. dog 3. pig'], ['4. Nối cột.', '1. cat', '2. dog', '3. pig']]) {
      const { questions } = read(...bare, ...items, 'Đáp án: 1-C, 2-A, 3-B');
      expect(questions.slice(0, 3).map((q) => q.answers)).toEqual([[], [], []]);
    }
    const inline = read(...bare, '4. Nối: 1. cat 2. dog', 'Đáp án: 1-C, 2-A');
    expect(inline.questions[3].answers).toEqual(['1-C, 2-A']);
  });

  // Item 4 looks like question 4, and 3 is both an item and the question itself.
  it.each([
    ['3. Nối: 1. cat 2. dog', '3. pig', '4. cow'],
    ['3. Nối cột.', '1. cat', '2. dog', '3. pig', '4. cow'],
    ['Câu 3. Nối cột.', '1. cat', '2. dog', '3. pig', '4. cow'],
  ])('is not the key when the items go past the number of the question: %s', (...items) => {
    const start = items[0].startsWith('Câu') ? ['Câu 1. one', ABCD, 'Câu 2. two', ABCD] : ['1. one', ABCD, '2. two', ABCD];
    const { questions } = read(...start, ...items, 'Đáp án: 1-C, 2-A, 3-B, 4-D');
    expect(questions.slice(0, 2).map((q) => q.answers)).toEqual([[], []]);
  });

  it('is the key when questions with options follow one with items', () => {
    const { questions } = read('1. one', ABCD, '2. Nối: 1. cat 2. dog', '3. thr', ABCD, '4. for', ABCD, 'Đáp án: 1.A 3.C 4.D');
    expect(questions.map((q) => q.answers)).toEqual([['go'], [], ['going'], ['gone']]);
  });

  it('is the key where a new part starts from 1 again', () => {
    const parts = ['PHẦN I', '1. one', ABCD, '2. two', ABCD, '3. thr', ABCD, 'PHẦN II', '1. for', ABCD, '2. fiv', ABCD];
    const { questions } = read(...parts, 'Đáp án phần II: 1.C 2.D');
    expect(questions.map((q) => q.answers)).toEqual([[], [], [], ['going'], ['gone']]);
  });

  it('is not typed as the answer of the last question of a part', () => {
    const { questions } = read('Câu 1. x', ABCD, 'Câu 2. (go)', 'Đáp án: 1.A 2.B', 'Câu 3. z', ABCD);
    expect(questions.map((q) => q.answers)).toEqual([[], [], []]);
    expect(questions[1].issues).toEqual([expect.stringMatching(/"1\.A 2\.B" là đáp án của nhiều câu/), NO_ANSWER]);
  });

  it('may repeat the number of the question', () => {
    const { questions } = read('Câu 1. x', ABCD, 'Đáp án: 1.D', 'Câu 2. y', ABCD, 'Đáp án: 2.B', 'Câu 3. z', ABCD, 'Đáp án: 2.B');
    expect(questions.map((q) => q.answers)).toEqual([['gone'], ['goes'], []]);
    expect(questions[2].issues).toEqual(['Không hiểu đáp án "2.B" trong dòng đáp án.', NO_ANSWER]);
  });
});

describe('signs before "Đáp án" and "Lời giải"', () => {
  it.each(['=> Đáp án: C', '→ Đáp án: C', '⇒ Đáp án C', '- Đáp án: C', '(Đáp án: C)'])('are skipped: %s', (line) => {
    const { questions, unused } = read('Câu 1. x', ABCD, line, '⇒ Lời giải: vì thế', 'Câu 2. y', ABCD);
    expect(questions[0]).toMatchObject({ answers: ['going'], explanation: 'vì thế', issues: [] });
    expect(unused).toEqual([]);
  });

  it('are not blanks to fill in', () => {
    expect(read('Câu 1. Complete:', '______ answer.', 'Đáp án: An').questions[0]).toMatchObject({
      prompt: 'Complete:\n______ answer.', answers: ['An'],
    });
  });
});

describe('a key table that cannot be read', () => {
  const exam = ['Câu 1. x', ABCD, 'Câu 2. y', ABCD, 'BẢNG ĐÁP ÁN'];
  it.each([
    ['a column for each exam', [['Câu', 'Mã 101', 'Mã 102'], ['1', 'A', 'C'], ['2', 'B', 'D']]],
    ['numbers with a dot', [['Câu', '101', '102'], ['1.', 'A', 'C'], ['2.', 'B', 'D']]],
    ['a row for each exam', [['Mã', '1', '2'], ['101', 'A', 'C'], ['102', 'B', 'D']]],
  ])('is shown as one text, with a note: %s', (_, rows) => {
    const { questions, unused, notes } = read(...exam, ...table(1, rows));
    expect(questions.map((q) => q.answers)).toEqual([[], []]);
    expect(unused).toEqual([{ place: 'Sau câu 2', text: rows.map((row) => row.join(' | ')).join('\n') }]);
    expect(notes).toEqual([expect.stringMatching(/nhiều mã đề.*chỉ giữ cột/)]);
  });

  it('has no note about exams when it has one column of answers', () => {
    const { unused, notes } = read(...exam, ...table(1, [['Câu', 'Đáp án', 'Vì sao'], ['1', 'A', 'số ít'], ['2', 'B', 'số nhiều']]));
    expect([unused.length, notes]).toEqual([1, []]);
  });

  it('stays in the explanation of a question', () => {
    const { questions, unused } = read('Câu 1. x', ABCD, 'LỜI GIẢI', 'Câu 1. A. Xem bảng:', ...table(1, [['go', 'went'], ['see', 'saw']]));
    expect(questions[0].explanation).toBe('Xem bảng:\ngo\nwent\nsee\nsaw');
    expect(unused).toEqual([]);
  });
});

describe('Chinese and Japanese labels', () => {
  it.each([
    ['A、老师  B、学生  C、医生'],
    ['A、老师 B、学生 C、医生'],
    ['Ａ．老师　Ｂ．学生　Ｃ．医生'],
    ['（Ａ）老师  （Ｂ）学生  （Ｃ）医生'],
    ['Ａ、老师\nＢ、学生\nＣ、医生'],
  ])('of options are read: %s', (line) => {
    expect(read('Câu 1. 他是谁？', line, '答案：B').questions[0]).toMatchObject({
      prompt: '他是谁？', options: ['老师', '学生', '医生'], answers: ['学生'], issues: [],
    });
  });

  it('of questions follow the rules of "1."', () => {
    const { questions } = read('１．他好吗？', ABCD, '2、你好吗？', ABCD, '答案：', '１．Ａ　２、Ｂ');
    expect(questions.map((q) => [q.place, q.prompt, q.answers[0]])).toEqual([['Câu 1', '他好吗？', 'go'], ['Câu 2', '你好吗？', 'goes']]);
    expect(read('Câu 1. x', '1、一', '2、二', 'A、a  B、b').questions).toMatchObject([{ prompt: 'x\n1、一\n2、二' }]);
  });

  it('leave wide letters in the text as they are', () => {
    const { questions, unused } = read('Câu 1. 价格：１００元（Ａ）？', 'A、１００％  B、５０％', 'Câu 2. x', 'Đáp án: ＯＫ！', 'ＨＥＬＬＯ：１');
    expect(questions[0]).toMatchObject({ prompt: '价格：１００元（Ａ）？', options: ['１００％', '５０％'] });
    expect(questions[1].answers).toEqual(['ＯＫ！']);
    expect(unused[0].text).toBe('ＨＥＬＬＯ：１');
  });

  it('are not found in a list of letters', () => {
    expect(read('Câu 1. A、B、C 都对吗？').questions[0]).toMatchObject({ type: 'TypedAnswer', prompt: 'A、B、C 都对吗？', issues: [NO_ANSWER] });
  });
});

describe('options that are not read', () => {
  const issue = 'Có vẻ có lựa chọn A, B, C nhưng web không đọc được.';
  it.each([['A 好  B 不好  C 再见'], ['A/ go  B/ goes  C/ going'], ['A go\nB goes\nC going']])('are reported: %s', (line) => {
    expect(read('Câu 1. x', line).questions[0].issues).toEqual([issue, NO_ANSWER]);
  });

  it.each(['A boy and a girl are here.', 'A, B and C are friends.', 'Look: A 好  B 不好  C 再见', 'A 好  C 不好  B 再见', 'A 好  B 不好'])(
    'are not seen in: %s',
    (line) => expect(read('Câu 1. x', line).questions[0].issues).toEqual([NO_ANSWER])
  );

  it('are not reported when others were read', () => {
    expect(read('Câu 1. A sees B near C?', ABCD).questions[0].issues).toEqual([NO_ANSWER]);
  });
});

describe('where the questions end', () => {
  const answersOf = (exam: ReturnType<typeof read>) => exam.questions.map((q) => q.answers.join('+'));

  it('is not at a solution when another part with new questions follows', () => {
    const part = (first: string, second: string, letters: string) => [
      `Câu 1. She ____ ${first}.`, ABCD, 'Lời giải', `Chọn ${letters[0]}`, `Câu 2. He ____ ${second}.`, ABCD, 'Lời giải', `Chọn ${letters[1]}`,
    ];
    const exam = read('PHẦN I', ...part('home', 'here', 'BA'), 'PHẦN II', ...part('there', 'away', 'CD'));
    expect(exam.questions.map((q) => [q.place, q.answers[0]])).toEqual([
      ['Câu 1 (PHẦN I)', 'goes'], ['Câu 2 (PHẦN I)', 'go'], ['Câu 1 (PHẦN II)', 'going'], ['Câu 2 (PHẦN II)', 'gone'],
    ]);
    const typed = read('PHẦN I', ...part('home', 'here', 'BA'), 'PHẦN II', 'Câu 1. (go) x', 'Lời giải', 'Đáp án: went');
    expect(answersOf(typed)).toEqual(['goes', 'go', 'went']);
  });

  it.each([
    ['in an option', ['Câu 1. one', 'A. Bắt đầu\tB. Tiếp', 'C.', 'Hết', 'Câu 2. two', ABCD], 0],
    ['in a passage', ['Câu 1. one', ABCD, 'Read the following passage. Questions 2 to 3.', 'Once.', 'The end.', 'Câu 2. x', ABCD, 'Câu 3. y', ABCD], 1],
    ['as a sentence', ['Câu 1. one', ABCD, 'Read the following passage. Questions 2 to 3.', 'Answer key is on page 5.', 'Câu 2. x', ABCD, 'Câu 3. y', ABCD], 1],
  ])('is not at "Hết" or "Answer key" %s when the numbers go on', (_, lines, passages) => {
    const exam = read(...lines);
    expect(exam.questions.map((q) => q.place)).toEqual(passages ? ['Câu 1', 'Câu 2', 'Câu 3'] : ['Câu 1', 'Câu 2']);
    expect([exam.passages.length, exam.notes]).toEqual([passages, []]);
  });

  it.each(['Hết', 'key', 'The end', '1-C, 2-A, 3-B'])('is not in the cell of an option: %s', (text) => {
    const { questions } = read('Câu 1. one', ABCD, 'Câu 2. two', ABCD, 'Câu 3. thr', ABCD, 'Câu 4. Cái nào?', ...table(1, [['A.', 'x', 'B.', text], ['C.', 'y', 'D.', 'z']]));
    expect(questions.map((q) => q.answers)).toEqual([[], [], [], []]);
    expect(questions[3].options).toEqual(['x', text, 'y', 'z']);
  });

  const three = ['Câu 1. one', ABCD, 'Câu 2. two', ABCD, 'Câu 3. thr', ABCD];
  it.each([
    ['A. 1-C, 2-A, 3-B, 4-D', 'B. 1-A, 2-B, 3-C, 4-D', 'C. 1-B, 2-C, 3-A, 4-D', 'D. 1-C, 2-B, 3-A, 4-D'],
    ['A. 1-C, 2-A, 3-B', 'B. 1-A, 2-B, 3-C', 'C. 1-B, 2-C, 3-A', 'D. 1-C, 2-B, 3-A'],
  ])('is not at options that match items: %s', (...lines) => {
    for (const next of [[], ['Câu 5. fiv', ABCD]]) {
      const { questions, notes } = read(...three, 'Câu 4. Match:', ...lines, ...next);
      expect(questions.map((q) => q.answers)).toEqual(Array(next.length ? 5 : 4).fill([]));
      expect([questions[3].options[1], notes]).toEqual([lines[1].slice(3), []]);
    }
  });

  it('is not at a line of pairs that may belong to the question above it', () => {
    for (const next of [[], ['Câu 5. fiv', ABCD]]) {
      const { questions } = read(...three, 'Câu 4. Match:', '1-C, 2-A, 3-B', ...next);
      expect(questions.map((q) => q.answers)).toEqual(Array(next.length ? 5 : 4).fill([]));
      expect(questions[3].issues[0]).toMatch(/"1-C, 2-A, 3-B".*không rõ/);
    }
  });

  it('is before another exam, and nothing after it is used', () => {
    const code = ['MÃ ĐỀ 101', 'Câu 1. It is a pity.', 'Câu 2. She started.'];
    const other = ['Câu 1. I am late.', 'Câu 2. He began.'];
    for (const between of [['HẾT', 'MÃ ĐỀ 102'], ['MÃ ĐỀ 102'], ['HẾT', 'ĐỀ SỐ 2']]) {
      const { questions, notes } = read(...code, ...between, ...other, 'ĐÁP ÁN', '1. went', '2. gone');
      expect(questions.map((q) => q.answers)).toEqual([[], []]);
      expect(notes).toEqual([expect.stringMatching(/tách mỗi đề/)]);
    }
    const choices = read('MÃ ĐỀ 101', ...three, 'HẾT', 'MÃ ĐỀ 102', 'Câu 1. two', ABCD, 'Câu 2. thr', ABCD, 'Câu 3. one', ABCD, 'ĐÁP ÁN', '1.A 2.B 3.C');
    expect(choices.questions.map((q) => q.answers)).toEqual([[], [], []]);
    expect(choices.notes).toEqual([expect.stringMatching(/tách mỗi đề/)]);
  });

  it('is before another exam without a code, whose key is not used', () => {
    const other = ['Câu 1. two', 'A. in  B. on  C. at  D. to', 'Câu 2. six', 'A. a  B. an  C. the  D. some'];
    const { questions, notes } = read('Câu 1. one', ABCD, 'Câu 2. two', ABCD, 'HẾT', ...other, 'ĐÁP ÁN', '1.B 2.C');
    expect(questions.map((q) => q.answers)).toEqual([[], []]);
    expect(notes).toEqual([expect.stringMatching(/tách mỗi đề/)]);
  });

  it('is at the key with the code of this exam', () => {
    const exam = read('MÃ ĐỀ 101', ...three, 'HẾT', 'ĐÁP ÁN', 'MÃ ĐỀ 101', '1.A 2.B 3.C');
    expect(answersOf(exam)).toEqual(['go', 'goes', 'going']);
  });

  it('"HẾT" alone only lets letters be answers', () => {
    const { questions, notes } = read('Câu 1. x', ABCD, 'Câu 2. y', 'HẾT', '1. A', '2. gone');
    expect(questions.map((q) => q.answers)).toEqual([['go'], []]);
    expect(notes).toHaveLength(1);
    const row = read('Câu 1. x', ABCD, 'Câu 2. y', 'HẾT', ...table(1, [['1', '2'], ['A', 'gone']]));
    expect(row.questions.map((q) => q.answers)).toEqual([['go'], []]);
    const named = read('Câu 1. x', ABCD, 'Câu 2. y', 'HẾT', ...table(1, [['Câu', '1', '2'], ['Đáp án', 'A', 'gone']]));
    expect(answersOf(named)).toEqual(['go', 'gone']);
  });

  it('a printed question needs more than the same options to be the same', () => {
    const { questions, notes } = read('Câu 1. She ____ home.', ABCD, 'Câu 2. x', ABCD, 'LỜI GIẢI', 'Câu 1. They ____ away.', ABCD, 'Chọn D', 'Câu 2. x', ABCD, 'Chọn B');
    expect(questions.map((q) => q.answers)).toEqual([[], ['goes']]);
    expect(notes).toEqual([expect.stringMatching(/1 câu có nội dung khác.*câu 1\)/)]);
  });

  it.each(['PHẦN ĐÁP ÁN', 'III. ĐÁP ÁN', 'ĐÁP ÁN GỢI Ý', 'ĐÁP ÁN - THANG ĐIỂM', 'ĐÁP ÁN – BIỂU ĐIỂM', 'GỢI Ý ĐÁP ÁN', 'PHẦN II. ĐÁP ÁN'])('is at "%s"', (title) => {
    const exam = read('Câu 1. x', ABCD, 'Câu 2. (go)', title, 'Câu 1. B', 'Câu 2. went');
    expect([answersOf(exam), exam.unused]).toEqual([['goes', 'went'], []]);
  });
});

describe('the direction of a key table', () => {
  const exam = ['Câu 1. x', ABCD, 'Câu 2. how many?', 'Câu 3. y', ABCD, 'Câu 4. how much?', 'ĐÁP ÁN'];
  const answersOf = (rows: string[][]) => read(...exam, ...table(1, rows)).questions.map((q) => q.answers.join('+'));

  it('is the same for the whole table, also when an answer is a number', () => {
    const rows = [['1', 'A'], ['2', '7'], ['3', 'B'], ['4', '5']];
    expect(answersOf([['Câu', 'Đáp án'], ...rows])).toEqual(['go', '7', 'goes', '5']);
    expect(answersOf(rows)).toEqual(['go', '7', 'goes', '5']);
    expect(answersOf([['Câu', '1', '2', '3', '4'], ['Đáp án', 'A', '7', 'B', '5']])).toEqual(['go', '7', 'goes', '5']);
  });

  it('is not guessed when both are possible', () => {
    const { questions, unused } = read('Câu 1. x', 'Câu 2. y', 'Câu 3. z', 'ĐÁP ÁN', ...table(1, [['1', '2'], ['3', '4']]));
    expect(questions.map((q) => q.answers)).toEqual([[], [], []]);
    expect(unused).toEqual([{ place: 'Sau câu 3', text: '1 | 2\n3 | 4' }]);
  });

  it('may have a column of points', () => {
    expect(answersOf([['Câu', 'Đáp án', 'Điểm'], ['1', 'A', '1'], ['2', '3', '1'], ['3', 'B', '2'], ['4', '5', '1']])).toEqual(['go', '3', 'goes', '5']);
    expect(answersOf([['1', 'A', '1'], ['2', '3', '1'], ['3', 'B', '2']])).toEqual(['', '', '', '']);
  });

  it('is not read when cells are merged downwards, and ignores columns without text', () => {
    const merged = table(1, [['1', 'A'], ['2', 'B']]).map((line) => ({ ...line, cell: { ...line.cell!, isTall: true } }));
    expect(read(...exam, ...merged).questions.map((q) => q.answers)).toEqual([[], [], [], []]);
    expect(answersOf([['1', '', 'A'], ['3', '', 'B']])).toEqual(['go', '', 'goes', '']);
  });
});

describe('marks that are not clear', () => {
  const answerOf = (line: string, ...key: string[]) => {
    const { answers, issues } = read('Câu 1. x', line, ...key).questions[0];
    return [answers[0] ?? null, issues[0] ?? null];
  };
  it.each([
    ['A. go\t{r|B. goes}\tC. {r|goi}ng\tD. gone', 'goes'],
    ['{u|A.} go\tB. {u|goes}\tC. going\tD. gone', 'go'],
    ['A. go\t{b|B. goes}\tC. {b|goi}ng\tD. gone', 'goes'],
    ['{u|A. go}\tB. g{u|oe}s\tC. going\tD. gone', 'go'],
  ])('leave the question open when another option is marked in part: %s', (line, marked) => {
    expect(answerOf(line)).toEqual([null, expect.stringMatching(/một phần/)]);
    expect(answerOf(line, 'ĐÁP ÁN', `1. ${marked}`)[0]?.replace(/\[\/?.\]/g, '')).toBe(marked);
  });

  it('are clear when every option has its underlined part', () => {
    expect(answerOf('A. s{u|ea}t\t{u|B.} br{u|ea}d\tC. m{u|ea}t\tD. t{u|ea}m')).toEqual(['br[u]ea[/u]d', null]);
  });
});

describe('labels in the text', () => {
  it('"Đáp án: 1.A 2.B" below question 1 needs its items', () => {
    const none = read('Câu 1. (go)', 'Đáp án: 1.A 2.B', 'Câu 2. x', ABCD).questions[0];
    expect([none.answers, none.issues[0]]).toEqual([[], expect.stringMatching(/đáp án của nhiều câu/)]);
    const items = read('Câu 1. Nối:', '1. cat', '2. dog', 'Đáp án: 1-C, 2-A', 'Câu 2. x', ABCD).questions[0];
    expect(items.answers).toEqual(['1-C, 2-A']);
  });

  it('"I." and "II." stay in the question while its options come after them', () => {
    const { questions, unused } = read('Câu 1. Chọn câu đúng:', 'I. He goes.', 'II. He go.', 'A. Chỉ I\tB. Chỉ II', 'Câu 2. x', ABCD);
    expect(questions[0]).toMatchObject({ prompt: 'Chọn câu đúng:\nI. He goes.\nII. He go.', options: ['Chỉ I', 'Chỉ II'] });
    expect([questions.length, unused]).toEqual([2, []]);
    const typed = read('Câu 1. Dịch:', 'I: Hello.', 'Đáp án: Xin chào').questions[0];
    expect(typed.issues).toEqual(expect.arrayContaining([expect.stringMatching(/"I" /)]));
    const sections = read('I. WORDS', 'Câu 1. x', 'Đáp án: a', 'II. VERBS', 'Câu 2. y', 'Đáp án: b');
    expect(sections.questions.map((q) => q.issues)).toEqual([[], []]);
  });

  it('"(A) go (B) goes" may be one space apart when the line starts with (A)', () => {
    expect(read('Câu 1. x', '(A) go (B) goes (C) going (D) gone').questions[0].options).toEqual(['go', 'goes', 'going', 'gone']);
    expect(read('Câu 1. The man (A) who (B) came (C) is here.').questions[0].options).toEqual([]);
  });

  it('A and B in the middle of a sentence are no options', () => {
    for (const prompt of ['Who is taller, Mr. A. Smith or Mr. B. Jones?', 'Carrots have vitamin A. Milk has vitamin B. And oranges?']) {
      expect(read(`Câu 1. ${prompt}`).questions[0]).toMatchObject({ prompt, options: [] });
    }
  });

  it('a last option without text does not take the next line, unless that is its cell', () => {
    const { questions, unused } = read('Câu 1. x', 'A. go\tB. goes', 'C.', 'Good luck');
    expect(questions[0]).toMatchObject({ options: ['go', 'goes', ''], issues: expect.arrayContaining(['Có lựa chọn không có chữ.']) });
    expect(unused).toEqual([{ place: 'Sau câu 1', text: 'Good luck' }]);
    expect(read('Câu 1. x', ...table(1, [['A.', 'go'], ['B.', 'goes']])).questions[0].options).toEqual(['go', 'goes']);
    expect(read('Câu 1. x', ...table(1, [['A.', 'go'], ['B.'], ['Good luck']])).questions[0].options).toEqual(['go', '']);
  });

  const list = ['2. Put in order:', '1. first', '2. second'];
  it('a list in a question numbered "2." stays there when its last item has the options', () => {
    const last = read('1. one', ABCD, ...list, 'A. 1-2\tB. 2-1');
    expect(last.questions.map((q) => [q.prompt, q.options.length])).toEqual([['one', 4], ['Put in order:\n1. first\n2. second', 2]]);
    const middle = read('1. one', ABCD, ...list, 'A. 1-2\tB. 2-1', '3. thr', ABCD);
    expect(middle.questions.map((q) => q.prompt)).toEqual(['one', 'Put in order:\n1. first\n2. second', 'thr']);
  });

  it('a list that may also be questions is reported at each of them', () => {
    const { questions } = read('1. one', ABCD, ...list);
    expect(questions.slice(1).map((q) => q.issues[0])).toEqual(Array(3).fill(expect.stringMatching(/đếm lại từ 1/)));
    const parts = read('1. one', ABCD, '2. two', ABCD, 'II. VERBS', '1. go', '2. see');
    expect(parts.questions.flatMap((q) => q.issues)).toEqual(Array(4).fill(NO_ANSWER));
  });
});

describe('time', () => {
  it.each<[string, string[]]>([
    ['spaces in a key', ['Câu 1. x', 'ĐÁP ÁN', `1. went${' '.repeat(10_000)}x`]],
    ['spaces after a number', ['Câu 1. x', 'ĐÁP ÁN', `1${' '.repeat(10_000)}x`]],
    ['"A." again and again', ['Câu 1. x', ' A.'.repeat(10_000)]],
    ['spaces after a letter', ['Câu 1. x', `B.${' '.repeat(10_000)}x`]],
    ['many titles', ['Câu 1. x', ABCD, 'Câu 2. y', ABCD, ...Array(3000).fill('Đáp án'), 'Câu 3. z', ABCD]],
    ['many "Hết"', ['Câu 1. x', ABCD, ...Array.from({ length: 1500 }, (_, i) => ['Hết', `Câu ${(i % 99) + 2}. y${i}`, ABCD]).flat()]],
  ])('stays short with %s', (_, lines) => {
    read('Câu 1. x');
    const start = performance.now();
    read(...lines);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
