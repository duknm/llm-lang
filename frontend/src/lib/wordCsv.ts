// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tách readWordRows nhận thẳng các ô, dùng chung cho CSV và Excel
// 2026-12-26: nhận tên cột "Từ (Giản thể)"
// 2026-12-23: chọn được dấu phân cách và dòng tiêu đề; giữ ngoặc kép không bọc cả ô; thêm tên cột
// 2026-12-23: tạo file

import { cleanText, WORD_LIMITS, wordKey } from '@/lib/lessonWords';
import { slugify } from '@/lib/utils';
import type { LessonWord } from '@/types/api';

type Column = keyof LessonWord;

export const MAX_CSV_BYTES = 1024 * 1024;
export const MAX_WORD_SHEET_BYTES = 5 * 1024 * 1024;

/** Column order of a file without a header row. */
const COLUMNS: Column[] = ['text', 'reading', 'meaningVi', 'example', 'textAlt'];

const COLUMN_LABELS: Record<Column, string> = {
  text: 'từ',
  reading: 'phiên âm',
  meaningVi: 'nghĩa',
  example: 'ví dụ',
  textAlt: 'dạng chữ thứ hai',
};

/** Header names after `slugify`, which drops case, accents and punctuation. */
const HEADER_NAMES: Record<Column, string[]> = {
  text: ['tu', 'tu-vung', 'chu', 'chu-han', 'han-tu', 'tieng-trung', 'gian-the', 'tu-gian-the', 'word', 'text', 'term', 'vocabulary', 'simplified'],
  reading: ['phien-am', 'cach-doc', 'pinyin', 'ipa', 'reading', 'pronunciation'],
  meaningVi: ['nghia', 'nghia-tieng-viet', 'nghia-cua-tu', 'y-nghia', 'dich-nghia', 'tieng-viet', 'meaning', 'meaning-vi', 'meaningvi', 'vietnamese', 'definition', 'translation'],
  example: ['vi-du', 'cau-vi-du', 'example', 'sentence', 'example-sentence'],
  textAlt: ['dang-chu-thu-hai', 'dang-thu-hai', 'phon-the', 'traditional', 'text-alt', 'textalt', 'alternative', 'alternative-form'],
};

export interface CsvRow {
  /** Line of the file where the row starts, from 1. */
  line: number;
  word: LessonWord;
}

export interface CsvError {
  line: number;
  message: string;
}

export type Delimiter = '\t' | ';' | ',';

/** How to read the text; whatever is left out is detected. */
export interface ReadOptions {
  delimiter?: Delimiter;
  hasHeader?: boolean;
}

export interface ParsedWords extends Required<ReadOptions> {
  rows: CsvRow[];
  errors: CsvError[];
}

/** A row that holds something, before it is known which column is which. */
export interface WordRecord {
  line: number;
  cells: string[];
  /** Why the row cannot be used at all. */
  problem?: string;
  /** For each cell, why it cannot be used. Only matters in a column that is read. */
  cellProblems?: (string | null)[];
}

/** The text of a CSV file without its BOM, or null when it is not UTF-8. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Zeros mean UTF-16; U+FFFD means another program already lost characters.
    return /[\0\uFFFD]/.test(text) ? null : text;
  } catch {
    return null;
  }
}

/** End of the quoted cell that starts at `start`, or null when that quote is never closed. */
function findClosingQuote(text: string, start: number): number | null {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] !== '"') continue;
    if (text[i + 1] !== '"') return i;
    i++;
  }
  return null;
}

/** Where the cell ends when only spaces follow its closing quote, otherwise null: the quotes are then part of the text. */
function endAfterQuote(text: string, closing: number, delimiter: string): number | null {
  let end = closing + 1;
  while (end < text.length && text[end] !== delimiter && !/[\r\n]/.test(text[end]) && /\s/.test(text[end])) end++;
  return end === text.length || text[end] === delimiter || /[\r\n]/.test(text[end]) ? end : null;
}

/** Splits delimited text into records. Quotes only wrap a whole cell: `5" nail` and `"hi" (polite)` stay as they are. */
function splitRecords(text: string, delimiter: string): WordRecord[] {
  const records: WordRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let line = 1;
  let startLine = 1;

  const endRecord = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) records.push({ line: startLine, cells });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && !cell.trim()) {
      const closing = findClosingQuote(text, i);
      if (closing === null) {
        records.push({ line, cells, problem: 'Dấu ngoặc kép mở ở dòng này không được đóng.' });
        return records;
      }
      const end = endAfterQuote(text, closing, delimiter);
      if (end !== null) {
        const quoted = text.slice(i + 1, closing);
        cell = quoted.replace(/""/g, '"');
        line += quoted.match(/\r\n|\r|\n/g)?.length ?? 0;
        // The delimiter or line end is handled next. A wrapped cell cannot be followed by another quote.
        i = end - 1;
        continue;
      }
    }
    if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRecord();
      startLine = ++line;
    } else {
      cell += char;
    }
  }
  endRecord();
  return records;
}

/** The column each cell names, and how many different columns that makes. */
function readHeader(cells: string[]): { columns: (Column | undefined)[]; found: number } {
  const columns = cells.map((cell) => {
    const name = slugify(cleanText(cell));
    return COLUMNS.find((column) => HEADER_NAMES[column].includes(name));
  });
  return { columns, found: new Set(columns.filter((column) => column !== undefined)).size };
}

/** Two known column names, or one that is alone in its row. */
function looksLikeHeader(cells: string[]): boolean {
  const { found } = readHeader(cells);
  return found >= 2 || (found === 1 && cells.filter((cell) => cell.trim()).length === 1);
}

/**
 * Tab when pasting from a spreadsheet, semicolon from Excel with Vietnamese settings, comma otherwise. The one that
 * comes first wins: a meaning may well contain more commas than the file has semicolons, but the word before it does not.
 */
function detectDelimiter(text: string): Delimiter {
  const cellsOf = (delimiter: Delimiter) => splitRecords(text, delimiter)[0]?.cells ?? [];
  if (cellsOf('\t').length > 1) return '\t';
  const [semicolon, comma] = [cellsOf(';'), cellsOf(',')];
  const isSemicolonFirst =
    semicolon.length > 1 && (comma.length < 2 || semicolon[0].length < comma[0].length);
  return isSemicolonFirst ? ';' : ',';
}

function checkWord(word: LessonWord): string | null {
  const missing = (['text', 'meaningVi'] as const).filter((column) => !word[column]);
  if (missing.length > 0) return `Thiếu ${missing.map((column) => COLUMN_LABELS[column]).join(' và ')}.`;
  if (/^[?\s]+$/.test(word.text)) return 'Chữ đã bị hỏng thành dấu "?". Hãy lưu lại file dạng "CSV UTF-8".';
  const tooLong = COLUMNS.find((column) => (word[column] ?? '').length > WORD_LIMITS[column]);
  return tooLong ? `Cột ${COLUMN_LABELS[tooLong]} dài quá ${WORD_LIMITS[tooLong]} ký tự.` : null;
}

/** Reads words from CSV text or from cells pasted from a spreadsheet. */
export function parseWords(input: string, options: ReadOptions = {}): ParsedWords {
  const source = input.replace(/^\uFEFF/, '');
  const delimiter = options.delimiter ?? detectDelimiter(source);
  return { ...readWordRows(splitRecords(source, delimiter), options.hasHeader), delimiter };
}

/** Finds the columns and checks every row. `isHeader`: whether the first row is one, detected when left out. */
export function readWordRows(records: WordRecord[], isHeader?: boolean): Omit<ParsedWords, 'delimiter'> {
  const first = records[0]?.cells ?? [];
  const hasHeader = isHeader ?? looksLikeHeader(first);
  const result: Omit<ParsedWords, 'delimiter'> = { rows: [], errors: [], hasHeader };
  if (records.length === 0) return result;

  // The author may say so for a header with unknown names: the row is then only left out.
  const { columns: named, found } = readHeader(first);
  const header = hasHeader && (isHeader === undefined || found >= 2) ? named : null;
  if (header) {
    const missing = (['text', 'meaningVi'] as const).filter((column) => !header.includes(column));
    if (missing.length > 0) {
      const names = missing.map((column) => `"${COLUMN_LABELS[column]}"`).join(' và ');
      result.errors.push({ line: records[0].line, message: `Dòng tiêu đề thiếu cột ${names}.` });
      return result;
    }
  }

  const columns = header ?? COLUMNS;
  for (const record of hasHeader ? records.slice(1) : records) {
    const cellOf = (column: Column) => cleanText(record.cells[columns.indexOf(column)] ?? '');
    const text = cellOf('text');
    const textAlt = cellOf('textAlt');
    const word: LessonWord = {
      text,
      textAlt: textAlt && textAlt !== text ? textAlt : null,
      reading: cellOf('reading') || null,
      meaningVi: cellOf('meaningVi'),
      example: cellOf('example') || null,
    };
    const cellProblem = COLUMNS.map((column) => record.cellProblems?.[columns.indexOf(column)]).find(Boolean);
    const message = record.problem ?? cellProblem ?? checkWord(word);
    if (message) result.errors.push({ line: record.line, message });
    else result.rows.push({ line: record.line, word });
  }
  return result;
}

/** Splits rows into new words and repeated ones, compared with `existing` and with each other. */
export function skipRepeated(rows: CsvRow[], existing: LessonWord[]): { words: LessonWord[]; repeatedLines: number[] } {
  const seen = new Set(existing.map(wordKey));
  const words: LessonWord[] = [];
  const repeatedLines: number[] = [];
  for (const { line, word } of rows) {
    const key = wordKey(word);
    if (seen.has(key)) {
      repeatedLines.push(line);
    } else {
      seen.add(key);
      words.push(word);
    }
  }
  return { words, repeatedLines };
}

/** Starts with a BOM, without which Excel misreads the file. */
export const SAMPLE_CSV =
  '\uFEFF' +
  [
    'từ,phiên âm,nghĩa,ví dụ,dạng chữ thứ hai',
    '你好,nǐ hǎo,xin chào,"你好,老师!",',
    '学习,xué xí,học; học tập,我学习中文。,學習',
    '谢谢,xiè xie,cảm ơn,谢谢你!,謝謝',
  ].join('\r\n') +
  '\r\n';
