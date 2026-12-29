// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đáp án gõ không có dấu [b], [u]; nhận loại câu tự luận; cột bị lặp không làm đáp án thành vị trí
// 2026-12-28: tạo file

import { finishExam, LITERAL_MARKS, MAX_OPTIONS, plainKey, splitAnswers } from '@/lib/importedExam';
import type { ImportedExam, ImportedPassage, ImportedQuestion } from '@/lib/importedExam';
import { gatherPassages } from '@/lib/quizPassages';
import { slugify } from '@/lib/utils';
import type { Sheet, SheetCell, SheetRow, Workbook } from '@/lib/xlsxFile';

const MAX_HEADER_LINE = 15;

/** Header names after `slugify`. */
const COLUMNS = {
  prompt: ['cau-hoi', 'noi-dung-cau-hoi', 'de-bai', 'question', 'question-text'],
  answer: ['dap-an', 'dap-an-dung', 'answer', 'correct-answer', 'correct-answers', 'correct-answer-s'],
  explanation: ['giai-thich', 'loi-giai', 'explanation', 'answer-explanation'],
  passage: ['bai-doc', 'so-bai-doc', 'passage'],
  type: ['loai-cau', 'question-type'],
};
const PASSAGE_COLUMNS = {
  number: ['so', 'so-bai-doc', 'number'],
  title: ['tieu-de', 'title'],
  content: ['noi-dung', 'content', 'passage'],
  source: ['nguon', 'source'],
};
const LETTER_OPTION = /^(?:(?:option|answer|lua-chon|phuong-an|dap-an)-)?([a-h])$/;
const NUMBER_OPTION = /^(?:option|answer|lua-chon|phuong-an|dap-an)-([1-8])$/;

type Found<Name extends string> = Partial<Record<Name, number>>;

interface Header {
  line: number;
  columns: Found<keyof typeof COLUMNS>;
  /** Column of each option, by its position. */
  options: number[];
  /** "Option 1" instead of "A": only then can an answer be a position. */
  isNumbered: boolean;
  unknown: string[];
  repeated: string[];
}

// Kahoot explains its columns: "Answer 1 - max 60 characters".
const headerName = (cell: SheetCell | undefined) => slugify((cell?.text ?? '').replace(/\[\/?[ub]\]/g, '').split(/\s[-–—]\s/)[0]);

function findColumns<Name extends string>(names: string[], known: Record<Name, string[]>): Found<Name> {
  const found: Found<Name> = {};
  for (const column of Object.keys(known) as Name[]) {
    const index = names.findIndex((name) => known[column].includes(name));
    if (index >= 0) found[column] = index;
  }
  return found;
}

function findHeader(sheet: Sheet): Header | null {
  for (const { line, cells } of sheet.rows.filter((row) => row.line <= MAX_HEADER_LINE)) {
    const names = Array.from(cells, headerName);
    const columns = findColumns(names, COLUMNS);
    if (columns.prompt === undefined || columns.answer === undefined) continue;
    const options: number[] = [];
    const repeated: string[] = [];
    let isNumbered = false;
    names.forEach((name, index) => {
      const number = NUMBER_OPTION.exec(name);
      const position = number ? Number(number[1]) - 1 : (LETTER_OPTION.exec(name)?.[1].charCodeAt(0) ?? NaN) - 97;
      if (Number.isNaN(position)) return;
      if (options[position] === undefined) {
        options[position] = index;
        if (number) isNumbered = true;
      } else repeated.push(cells[index].text);
    });
    const used = new Set([...Object.values(columns), ...options]);
    const unknown = cells.flatMap(({ text }, index) => (text && !used.has(index) && !repeated.includes(text) ? [text] : []));
    return { line, columns, options, isNumbered, unknown, repeated };
  }
  return null;
}

const isPassageSheet = (sheet: Sheet) => ['bai-doc', 'passage', 'passages'].includes(slugify(sheet.name));

/** Sheets with a question and an answer column; the others, such as instructions, are skipped. */
export const questionSheets = (book: Workbook): string[] =>
  book.sheets.filter((sheet) => !isPassageSheet(sheet) && findHeader(sheet)).map((sheet) => sheet.name);

const at = (row: SheetRow, column: number | undefined): SheetCell =>
  (column === undefined ? undefined : row.cells[column]) ?? { text: '', problem: null, hasLiteralMarks: false };

/** Which option the answer means. Every way of reading it has to lead to the same one. */
function readAnswer(answer: string, options: string[], isNumbered: boolean): { index: number } | { issue: string } {
  const same = (key: (text: string) => string) => options.flatMap((option, i) => (option && key(option) === key(answer) ? [i] : []));
  const exact = same((text) => text);
  const found = new Set(exact.length > 0 ? exact : same(plainKey));
  const letter = /^\(?([A-H])\)?[.)]?$/i.exec(answer);
  if (letter) found.add(letter[1].toUpperCase().charCodeAt(0) - 65);
  if (isNumbered && /^[1-8]$/.test(answer)) found.add(Number(answer) - 1);

  const isList = /^(?:[A-H]|[1-8])(?:\s*[,;&]\s*(?:[A-H]|[1-8]))+$/i.test(answer);
  // "1,3" may be the text of an option, unless the answers of this file are positions.
  if (isList && (found.size === 0 || isNumbered)) return { issue: `Có nhiều đáp án đúng (${answer}), web chỉ nhận một.` };
  if (found.size === 0) return { issue: `Đáp án "${answer}" không khớp với lựa chọn nào.` };
  if (found.size > 1) return { issue: `Đáp án "${answer}" hiểu được theo hai cách, ra hai lựa chọn khác nhau.` };
  const [index] = found;
  return options[index] ? { index } : { issue: `Đáp án "${answer}" chỉ tới một lựa chọn không có.` };
}

function readQuestion(row: SheetRow, header: Header): ImportedQuestion {
  const { columns, isNumbered } = header;
  const issues: string[] = [];
  const read = (column: number | undefined, name: string) => {
    const cell = at(row, column);
    if (cell.problem) issues.push(`${name}: ${cell.problem}`);
    if (cell.hasLiteralMarks) issues.push(LITERAL_MARKS);
    return cell.text;
  };

  const prompt = read(columns.prompt, 'Câu hỏi');
  const optionCells = Array.from(header.options, (column, i) => ({
    text: read(column, `Lựa chọn ${String.fromCharCode(65 + i)}`),
    // A date leaves an empty option for the author to fill in; an empty cell is no option.
    isGiven: at(row, column).text !== '' || at(row, column).problem !== null,
  }));
  const given = optionCells.filter(({ isGiven }) => isGiven);
  const answer = read(columns.answer, 'Đáp án');
  const isAnswerUnsure = at(row, columns.answer).problem !== null;
  const isChoice = given.length > 0;
  if (optionCells.some(({ isGiven }, i) => !isGiven && optionCells.slice(i).some((other) => other.isGiven))) {
    issues.push('Có ô lựa chọn để trống ở giữa.');
  }

  let answers: string[] = [];
  const type = at(row, columns.type).text;
  const isTypedType = !isChoice && /tự luận|gõ|điền|fill|trả lời ngắn|short|essay|open/i.test(type);
  if (type && !isTypedType && !/multiple.?choice|single|trắc nghiệm|chọn/i.test(type)) {
    issues.push(`Loại câu "${type}" có thể không phải câu chọn một đáp án.`);
  } else if (answer && !isAnswerUnsure) {
    if (!isChoice) {
      if (/^[A-H]$/.test(answer)) issues.push(`Đáp án là chữ cái ${answer} nhưng câu không có lựa chọn nào.`);
      // What a learner types has no format. Marks that are in the file itself were reported.
      else answers = splitAnswers(answer.replace(/\[\/?[ub]\]/g, ''));
    } else {
      const result = readAnswer(answer, optionCells.map(({ text }) => text), isNumbered);
      if ('issue' in result) issues.push(result.issue);
      else answers = [optionCells[result.index].text];
    }
  }
  if (!prompt) issues.push('Câu này không có đề.');
  return {
    place: `Dòng ${row.line}`,
    type: isChoice ? 'SingleChoice' : 'TypedAnswer',
    prompt,
    options: given.map(({ text }) => text),
    answers,
    answerSource: answers.length > 0 ? 'cột đáp án' : null,
    explanation: read(columns.explanation, 'Giải thích'),
    passage: null,
    issues,
  };
}

function readPassages(book: Workbook, exam: Pick<ImportedExam, 'notes' | 'unused'>) {
  const passages = new Map<string, ImportedPassage & { issues: string[] }>();
  const sheet = book.sheets.find(isPassageSheet);
  const header = sheet?.rows.find((row) => {
    const { number, content } = findColumns(Array.from(row.cells, headerName), PASSAGE_COLUMNS);
    return row.line <= MAX_HEADER_LINE && number !== undefined && content !== undefined;
  });
  if (!sheet) return passages;
  if (!header) {
    exam.notes.push(`Trang "${sheet.name}" thiếu cột "Số" hoặc "Nội dung" nên không đọc được bài đọc.`);
    return passages;
  }
  const columns = findColumns(Array.from(header.cells, headerName), PASSAGE_COLUMNS);
  for (const row of sheet.rows.filter(({ line }) => line > header.line)) {
    const number = at(row, columns.number).text;
    const content = at(row, columns.content);
    const place = `Trang "${sheet.name}", dòng ${row.line}`;
    if (!number || !content.text || passages.has(number)) {
      const reason = passages.has(number) ? `số ${number} bị lặp` : `thiếu ${number ? 'nội dung' : 'số'}`;
      exam.notes.push(`${place}: ${reason}, không đưa vào.`);
      if (content.text) exam.unused.push({ place, text: content.text });
      continue;
    }
    const [title, source] = [at(row, columns.title), at(row, columns.source)];
    const cells = [content, title, source];
    passages.set(number, {
      title: title.text,
      content: content.text,
      source: source.text,
      issues: [
        ...cells.flatMap(({ problem }) => (problem ? [`Bài đọc ${number}: ${problem}`] : [])),
        ...(cells.some(({ hasLiteralMarks }) => hasLiteralMarks) ? [LITERAL_MARKS] : []),
      ],
    });
  }
  return passages;
}

/** Reads the questions of one sheet, one in each row. */
export function readExamSheet(book: Workbook, name: string): ImportedExam {
  const sheet = book.sheets.find((other) => other.name === name)!;
  const header = findHeader(sheet)!;
  const notes: string[] = [];
  const unused: ImportedExam['unused'] = [];
  const unreadable: ImportedExam['unreadable'] = [];
  const passages = readPassages(book, { notes, unused });
  if (book.hidden.length > 0) notes.push(`Trang tính đang ẩn không được đọc: ${book.hidden.join(', ')}.`);
  if (header.unknown.length > 0) notes.push(`Cột không dùng: ${header.unknown.join(', ')}.`);
  if (header.repeated.length > 0) notes.push(`Cột bị lặp, chỉ dùng cột đầu tiên: ${header.repeated.join(', ')}.`);
  for (const row of sheet.rows.filter(({ line }) => line < header.line)) {
    unused.push({ place: `Dòng ${row.line}`, text: row.cells.map(({ text }) => text).filter(Boolean).join(' ') });
  }

  const passageColumn = header.columns.passage;
  /** A merged cell only has a value in its first row. */
  const passageCell = (row: SheetRow): SheetCell => {
    const merged = sheet.merged.find(
      ({ rows, columns }) =>
        passageColumn !== undefined && columns[0] <= passageColumn && passageColumn <= columns[1] && rows[0] <= row.line && row.line <= rows[1]
    );
    const first = merged && sheet.rows.find(({ line }) => line === merged.rows[0]);
    return first ? at(first, merged.columns[0]) : at(row, passageColumn);
  };

  const used = [...Object.values(header.columns), ...header.options];
  const read: { question: ImportedQuestion; key: number; passageKey: number | null }[] = [];
  const numbers = [...passages.keys()];
  for (const row of sheet.rows.filter(({ line }) => line > header.line)) {
    const place = `Dòng ${row.line}`;
    const own = used.filter((column) => column !== passageColumn).map((column) => at(row, column));
    const text = row.cells.map((cell) => cell.text).filter(Boolean).join(' | ');
    if (own.every((cell) => !cell.text && !cell.problem)) {
      unused.push({ place, text });
      continue;
    }
    const question = readQuestion(row, header);
    const reason =
      question.options.length === 1
        ? 'Chỉ có một lựa chọn.'
        : question.options.length > MAX_OPTIONS
          ? `Có ${question.options.length} lựa chọn, tối đa ${MAX_OPTIONS}.`
          : !question.prompt && question.options.length === 0
            ? 'Câu không có đề và không có lựa chọn.'
            : null;
    if (reason) {
      unreadable.push({ place, text, reason });
      continue;
    }
    const isMerged = sheet.merged.some(
      ({ rows, columns }) =>
        rows[0] <= row.line && row.line <= rows[1] && used.some((c) => c !== passageColumn && columns[0] <= c && c <= columns[1])
    );
    if (isMerged) question.issues.push('Dòng này có ô gộp: chữ chỉ nằm ở ô đầu tiên của vùng gộp.');
    const { text: number, problem } = passageCell(row);
    if (problem) question.issues.push(`Bài đọc: ${problem}`);
    if (number && !passages.has(number)) question.issues.push(`Không có bài đọc số ${number}.`);
    read.push({ question, key: row.line, passageKey: passages.has(number) ? numbers.indexOf(number) : null });
  }

  const gathered = gatherPassages(read);
  if (gathered.some((item, index) => item !== read[index])) {
    const apart = new Set<number>();
    read.forEach(({ question, passageKey }, index) => {
      if (passageKey === null) return;
      if (apart.has(passageKey) && read[index - 1].passageKey !== passageKey) {
        question.issues.push('Các câu của bài đọc này không đứng liền nhau trong file, web đã đưa về cạnh nhau.');
      }
      apart.add(passageKey);
    });
  }

  // Only passages with questions, in the order of these.
  const order = [...new Set(gathered.flatMap(({ passageKey }) => passageKey ?? []))];
  for (const { question, passageKey } of gathered) if (passageKey !== null) question.passage = order.indexOf(passageKey);
  order.forEach((passageKey) => {
    const first = gathered.find((item) => item.passageKey === passageKey)!;
    first.question.issues.push(...passages.get(numbers[passageKey])!.issues);
  });
  for (const [index, number] of numbers.entries()) {
    if (order.includes(index)) continue;
    notes.push(`Bài đọc số ${number} không có câu hỏi nào, không đưa vào.`);
    unused.push({ place: `Bài đọc số ${number}`, text: passages.get(number)!.content });
  }

  return finishExam({
    questions: gathered.map(({ question }) => question),
    passages: order.map((index) => {
      const { title, content, source } = passages.get(numbers[index])!;
      return { title, content, source };
    }),
    unreadable,
    unused,
    notes,
  });
}
