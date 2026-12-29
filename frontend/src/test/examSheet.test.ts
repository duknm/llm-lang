// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { readFileSync } from 'fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openExamFile } from '@/lib/examFile';
import { NO_ANSWER } from '@/lib/importedExam';
import { openOfficeFile } from '@/lib/officeFile';
import { readXlsx } from '@/lib/xlsxFile';

const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** A cell: text, a number, or its XML from `raw`. */
type Cell = string | number | null | { type: string; style?: number; xml: string };
interface TestSheet {
  name: string;
  /** Null is an empty row. */
  rows: (Cell[] | null)[];
  isHidden?: boolean;
  merged?: string[];
}
const raw = (type: string, xml: string, style = 0): Cell => ({ type, xml, style });
const rich = (...runs: [string, string][]) =>
  runs.map(([text, format]) => `<r><rPr>${format}</rPr><t xml:space="preserve">${text}</t></r>`).join('');
const inline = (...runs: [string, string][]) => raw('inlineStr', `<is>${rich(...runs)}</is>`);

function xlsx(sheets: TestSheet[], shared: string[] = []): Uint8Array {
  const cellXml = (cell: Cell, reference: string) => {
    if (cell === null) return '';
    if (typeof cell === 'number') return `<c r="${reference}"><v>${cell}</v></c>`;
    if (typeof cell === 'string') return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${cell}</t></is></c>`;
    return `<c r="${reference}" s="${cell.style}" t="${cell.type}">${cell.xml}</c>`;
  };
  const files: Record<string, string> = {
    '[Content_Types].xml': '<Types/>',
    'xl/workbook.xml': `<workbook ${S} xmlns:r="${REL}"><sheets>${sheets
      .map(({ name, isHidden }, i) => `<sheet name="${name}" sheetId="${i + 1}" ${isHidden ? 'state="hidden"' : ''} r:id="rId${i + 1}"/>`)
      .join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('')}<Relationship Id="s" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="t" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    // Styles 1 and 2: a date and a percentage.
    'xl/styles.xml': `<styleSheet ${S}><cellXfs>${[0, 14, 9].map((id) => `<xf numFmtId="${id}" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`,
    'xl/sharedStrings.xml': `<sst ${S}>${shared.map((text) => `<si>${text}</si>`).join('')}</sst>`,
  };
  sheets.forEach(({ rows, merged = [] }, i) => {
    const data = rows
      .map((row, r) => row && `<row r="${r + 1}">${row.map((cell, c) => cellXml(cell, `${String.fromCharCode(65 + c)}${r + 1}`)).join('')}</row>`)
      .join('');
    files[`xl/worksheets/sheet${i + 1}.xml`] =
      `<worksheet ${S}><sheetData>${data}</sheetData><mergeCells>${merged.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells></worksheet>`;
  });
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}

const HEADER = ['Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án', 'Giải thích', 'Bài đọc'];
const open = (sheets: TestSheet[], shared?: string[]) => openExamFile(xlsx(sheets, shared));
const read = async (rows: TestSheet['rows'], more: Partial<TestSheet> = {}, others: TestSheet[] = [], shared?: string[]) =>
  (await open([{ name: 'Câu hỏi', rows, ...more }, ...others], shared)).read();
/** The only question of a sheet with the usual header. */
const one = async (row: Cell[], header: Cell[] = HEADER) => (await read([header, row])).questions[0];

describe('the sample file', () => {
  it('gives the same kind of exam as Word', async () => {
    const file = await openExamFile(new Uint8Array(readFileSync('public/de-mau.xlsx')));
    expect(file.sheets).toEqual(['Câu hỏi']);
    const exam = file.read();
    expect(exam.questions.map(({ answers }) => answers.join('+'))).toEqual([
      'br[u]ea[/u]d', 'goes', 'rains', 'simple', 'The soil was too dry.', 'Her grandmother', 'have lived+’ve lived', 'nǐ hǎo+nǐhǎo',
    ]);
    expect(exam.questions.map(({ place, passage }) => [place, passage]).slice(3, 6)).toEqual([['Dòng 5', null], ['Dòng 6', 0], ['Dòng 7', 0]]);
    expect(exam.questions[3].prompt).toBe('Chọn từ gần nghĩa nhất với từ gạch chân: The test was very [u]easy[/u].');
    expect(exam.questions.flatMap(({ issues }) => issues)).toEqual([]);
    expect(exam.passages).toMatchObject([{ title: "Lan's garden", source: 'Tự soạn' }]);
    expect([exam.unreadable, exam.unused, exam.notes, exam.problem]).toEqual([[], [], [], null]);
  });
});

describe('columns', () => {
  it('are found by name within the first 15 rows, and unknown ones are listed', async () => {
    const { questions, notes, unused } = await read([
      ['Đề ôn tập'], null, ['Đáp án', 'Ghi chú', 'B', 'A', 'Câu hỏi'], null, ['A', 'dễ', 'y', 'x', 'Chọn?'],
    ]);
    expect(questions).toMatchObject([{ place: 'Dòng 5', prompt: 'Chọn?', options: ['x', 'y'], answers: ['x'] }]);
    expect(notes).toEqual(['Cột không dùng: Ghi chú.']);
    expect(unused).toEqual([{ place: 'Dòng 1', text: 'Đề ôn tập' }]);
    await expect(read([...Array(15).fill(['x']), HEADER, ['q', 'a', 'b', null, null, 'A']])).rejects.toThrow(/Không trang tính nào/);
  });

  it('may be those of Quizizz and Kahoot', async () => {
    const quizizz = ['Question Text', 'Question Type', 'Option 1', 'Option 2', 'Option 3', 'Correct Answer', 'Time in seconds'];
    expect(await one(['q', 'Multiple Choice', 'x', 'y', 'z', 2, 30], quizizz)).toMatchObject({ options: ['x', 'y', 'z'], answers: ['y'] });
    const blank = await one(['q', 'Fill-in-the-Blank', 'x', 'y', null, null, 30], quizizz);
    expect([blank.answers, blank.issues[0]]).toEqual([[], expect.stringMatching(/Fill-in-the-Blank/)]);

    const kahoot = ['Question - max 95 characters', 'Answer 1 - max 60 characters', 'Answer 2 - max 60 characters', 'Time limit (sec)', 'Correct answer(s) - choose at least one'];
    const { questions } = await read([...Array(7).fill(null), kahoot, ['q', 'x', 'y', 20, 1], ['q', 'x', 'y', 20, '1,2']]);
    expect(questions.map(({ place, answers }) => [place, answers])).toEqual([['Dòng 9', ['x']], ['Dòng 10', []]]);
    expect(questions[1].issues[0]).toMatch(/nhiều đáp án đúng/);
  });

  it('skips sheets without them, and lets the author choose among several', async () => {
    const file = await open([
      { name: 'Hướng dẫn', rows: [['Cách dùng', 'x']] },
      { name: 'Đề 1', rows: [HEADER, ['q1', 'a', 'b', null, null, 'A']] },
      { name: 'Nháp', rows: [HEADER, ['q', 'a', 'b', null, null, 'A']], isHidden: true },
      { name: 'Đề 2', rows: [HEADER, ['q2', 'a', 'b', null, null, 'B']] },
    ]);
    expect(file.sheets).toEqual(['Đề 1', 'Đề 2']);
    expect([file.read().questions[0].prompt, file.read('Đề 2').questions[0].prompt]).toEqual(['q1', 'q2']);
    expect(file.read().notes).toEqual(['Trang tính đang ẩn không được đọc: Nháp.']);
  });
});

describe('answers', () => {
  const NUMBERED = ['Question', 'Option 1', 'Option 2', 'Option 3', 'Option 4', 'Answer'];
  it.each<[string, Cell[], Cell[], string | null, RegExp?]>([
    ['a letter', ['q', 'x', 'y', 'z', null, 'b'], HEADER, 'y'],
    ['the text of an option', ['q', 'x', 'y', 'z', null, 'y'], HEADER, 'y'],
    ['a position when options are numbered', ['q', 'x', 'y', 'z', null, 2], NUMBERED, 'y'],
    ['a number that is the text of an option', ['q', 1, 2, 3, null, 3], HEADER, '3'],
    ['a position when options have letters', ['q', 'x', 'y', 'z', null, 2], HEADER, null, /không khớp/],
    ['a position and a text that disagree', ['q', 3, 2, 1, null, 3], NUMBERED, null, /hai cách/],
    ['a letter and a text that disagree', ['q', 'B', 'A', 'C', null, 'A'], HEADER, null, /hai cách/],
    ['several answers', ['q', 'x', 'y', 'z', null, 'A, C'], HEADER, null, /nhiều đáp án đúng/],
    ['a letter without an option', ['q', 'x', 'y', 'z', null, 'D'], HEADER, null, /lựa chọn không có/],
    ['something else', ['q', 'x', 'y', 'z', null, 'w'], HEADER, null, /không khớp/],
    ['nothing', ['q', 'x', 'y', 'z', null, null], HEADER, null, /Chưa có đáp án/],
  ])('as %s', async (_, row, header, answer, issue) => {
    const { answers, issues } = await one(row, header);
    expect(answers).toEqual(answer === null ? [] : [answer]);
    expect(issues[0] ?? '').toMatch(issue ?? /^$/);
  });

  it('are typed when there are no options', async () => {
    expect(await one(['q', null, null, null, null, 'went / gone; go'])).toMatchObject({ type: 'TypedAnswer', answers: ['went', 'gone', 'go'] });
    expect((await one(['q', null, null, null, null, 'B'])).issues[0]).toMatch(/không có lựa chọn nào/);
  });

  it('keep their column when an option is left out', async () => {
    const { options, answers, issues } = await one(['q', 'x', null, 'z', null, 'C']);
    expect([options, answers, issues]).toEqual([['x', 'z'], ['z'], ['Có ô lựa chọn để trống ở giữa.']]);
  });

  it('may leave the marks of the option out', async () => {
    const option = inline(['br', ''], ['ea', '<u/>'], ['d', '']);
    expect((await one(['q', 'seat', option, null, null, 'bread'])).answers).toEqual(['br[u]ea[/u]d']);
  });
});

describe('cells that Excel changed', () => {
  it('are reported with their row, never taken as they are', async () => {
    const { questions } = await read([
      HEADER,
      ['q', raw('n', '<v>45000</v>', 1), 'y', null, null, 'B'],
      ['q', raw('n', '<v>0.5</v>', 2), 'y', null, null, 'B'],
      ['q', raw('e', '<v>#N/A</v>'), 'y', null, null, 'B'],
      ['q', 'x', 'y', null, null, raw('n', '<v>45000</v>', 1)],
    ]);
    expect(questions.map(({ options, answers }) => [options[0], answers[0]])).toEqual([['', 'y'], ['0.5', 'y'], ['', 'y'], ['x', undefined]]);
    expect(questions.map(({ issues }) => issues[0])).toEqual([
      expect.stringMatching(/^Lựa chọn A: Excel đã đổi ô này thành ngày/), expect.stringMatching(/định dạng riêng.*"0.5"/),
      expect.stringMatching(/Ô bị lỗi #N\/A/), expect.stringMatching(/^Đáp án: Excel đã đổi/),
    ]);
  });

  it('that are empty for that reason are not called the same', async () => {
    const date = raw('n', '<v>45000</v>', 1);
    const { issues } = await one(['q', date, date, 'z', null, 'C']);
    expect(issues).toEqual([expect.stringMatching(/^Lựa chọn A/), expect.stringMatching(/^Lựa chọn B/)]);
  });

  it('give True and False as Excel shows them, numbers and formulas as text', async () => {
    const yes = raw('b', '<v>1</v>');
    expect(await one(['q', yes, raw('b', '<v>0</v>'), raw('str', '<f>B1</f><v>abc</v>'), 1.5, yes])).toMatchObject({
      options: ['TRUE', 'FALSE', 'abc', '1.5'], answers: ['TRUE'], issues: [],
    });
  });

  it('are found far from the table', async () => {
    const far = '<c r="XFD1048576" t="n"><v>1</v></c>';
    const bytes = xlsx([{ name: 'Đề', rows: [HEADER, [raw('n', `<v>1</v></c>${far}<c r="B2">`)]] }]);
    await expect(openExamFile(bytes)).rejects.toThrow(/Trang tính quá lớn/);
  });
});

describe('underlined and bold words', () => {
  const pronunciation = rich(['s', ''], ['ea', '<u/>'], ['t', '<u val="none"/>']);
  it('are kept from shared strings and from cells', async () => {
    const shared = raw('s', '<v>0</v>');
    const { questions } = await read([HEADER, [inline(['It is ', ''], ['not ', '<b/><u/>'], ['x', '<b val="0"/>']), shared, 'y', null, null, 'A']], {}, [], [pronunciation]);
    expect(questions[0]).toMatchObject({ prompt: 'It is [b][u]not[/u][/b] x', options: ['s[u]ea[/u]t', 'y'], answers: ['s[u]ea[/u]t'] });
  });

  it('do not count when all of the cell has the format', async () => {
    expect((await one([inline(['All ', '<b/>'], ['bold', '<b/><i/>']), 'x', 'y', null, null, 'A'])).prompt).toBe('All bold');
  });

  it('are left out when they are not asked for', async () => {
    const book = await readXlsx(openOfficeFile(xlsx([{ name: 'Từ', rows: [[raw('s', '<v>0</v>')]] }], [pronunciation])), { keepMarks: false });
    expect(book.sheets[0].rows[0].cells[0].text).toBe('seat');
  });

  it('are missed when the question speaks of them, and "[u]" in the file is reported', async () => {
    expect((await one(['Từ có phần gạch chân khác?', 'seat', 'bread', null, null, 'A'])).issues[0]).toMatch(/không thấy chữ nào/);
    expect((await one(['q', 's[u]ea[/u]t', 'bread', null, null, 'A'])).issues[0]).toMatch(/có sẵn chữ \[u\]/);
  });
});

describe('passages', () => {
  const PASSAGES: TestSheet = { name: 'Bài đọc', rows: [['Số', 'Tiêu đề', 'Nội dung', 'Nguồn'], [1, 'T1', 'Một', null], [2, null, 'Hai', 'N2'], [3, null, 'Ba', null]] };
  const row = (prompt: string, passage: Cell = null): Cell[] => [prompt, 'x', 'y', null, null, 'A', null, passage];

  it('come in the order of their questions, and only when they have some', async () => {
    const { questions, passages, notes, unused } = await read([HEADER, row('a', 2), row('b', '2'), row('c'), row('d', 1), row('e', 7)], {}, [PASSAGES]);
    expect(passages).toEqual([{ title: '', content: 'Hai', source: 'N2' }, { title: 'T1', content: 'Một', source: '' }]);
    expect(questions.map(({ passage }) => passage)).toEqual([0, 0, null, 1, null]);
    expect(questions[4].issues).toEqual(['Không có bài đọc số 7.']);
    expect(notes).toEqual(['Bài đọc số 3 không có câu hỏi nào, không đưa vào.']);
    expect(unused).toEqual([{ place: 'Bài đọc số 3', text: 'Ba' }]);
  });

  it('get their questions together, and say so', async () => {
    const { questions } = await read([HEADER, row('a', 1), row('b'), row('c', 1)], {}, [PASSAGES]);
    expect(questions.map(({ place, passage }) => [place, passage])).toEqual([['Dòng 2', 0], ['Dòng 4', 0], ['Dòng 3', null]]);
    expect(questions[1].issues).toEqual([expect.stringMatching(/không đứng liền nhau/)]);
  });

  it('are taken from merged cells, while other merged cells are reported', async () => {
    const { questions } = await read([HEADER, row('a', 1), row('b'), row('c'), row('d')], { merged: ['H2:H3', 'A4:B4'] }, [PASSAGES]);
    expect(questions.map(({ passage }) => passage)).toEqual([0, 0, null, null]);
    expect(questions.map(({ issues }) => issues.length)).toEqual([0, 0, 1, 0]);
    expect(questions[2].issues[0]).toMatch(/ô gộp/);
  });
});

describe('rows and limits', () => {
  it('gives the row number of Excel, and shows rows that cannot be used', async () => {
    const { questions, unreadable } = await read([HEADER, null, ['q', 'x', 'y', null, null, 'A'], null, null, ['q', 'x', null, null, null, 'A'], [null, null, null, null, null, 'A']]);
    expect(questions.map(({ place }) => place)).toEqual(['Dòng 3']);
    expect(unreadable).toEqual([
      { place: 'Dòng 6', text: 'q | x | A', reason: 'Chỉ có một lựa chọn.' },
      { place: 'Dòng 7', text: 'A', reason: 'Câu không có đề và không có lựa chọn.' },
    ]);
  });

  it('has one message when there are too many questions', async () => {
    const { problem } = await read([HEADER, ...Array.from({ length: 101 }, () => ['q', 'x', 'y', null, null, null])]);
    expect(problem).toMatch(/có 101 câu.*chia thành nhiều file/);
    const { questions } = await read([HEADER, ['q', 'x', 'y', null, null, null]]);
    expect(questions[0].issues).toEqual([NO_ANSWER]);
  });

  it('tells a damaged file from other files', async () => {
    await expect(openExamFile(zipSync({ 'xl/workbook.xml': strToU8('<workbook>') }))).rejects.toThrow(/bị hỏng/);
    await expect(openExamFile(zipSync({ 'xl/workbook.xml': strToU8('<workbook/>') }))).rejects.toThrow(/bị hỏng/);
  });
});
