// LỊCH SỬ THAY ĐỔI
// 2026-12-29: mọi phần XML đều qua bước chặn DOCTYPE; checkSize không chậm đi khi ô có rất nhiều thuộc tính
// 2026-12-28: tạo file

import { strToU8, zipSync } from 'fflate';
// The entry without Web Workers: they are made from Blobs, which jsdom lacks and a Content-Security-Policy would block.
import readWorkbook from 'read-excel-file/universal-single-thread';
import { decodeXml, DAMAGED, OfficeFileError, parseXml } from '@/lib/officeFile';
import type { OfficeFile } from '@/lib/officeFile';

const MAX_XLSX_XML_BYTES = 50 * 1024 * 1024;
/** Cells up to the last one with a value, empty ones included: the library makes all of them. */
const MAX_CELLS = 5_000_000;

export interface SheetCell {
  text: string;
  /** Why the text may differ from what the author sees in Excel. */
  problem: string | null;
  /** The text held "[u]" or "[b]" before any marks were added. */
  hasLiteralMarks: boolean;
}

export interface SheetRow {
  /** The row number that Excel shows. */
  line: number;
  cells: SheetCell[];
}

export interface Sheet {
  name: string;
  /** Without empty rows. */
  rows: SheetRow[];
  /** First and last row and column of merged cells; rows as in `line`, columns from 0. */
  merged: { rows: [number, number]; columns: [number, number] }[];
}

export interface Workbook {
  sheets: Sheet[];
  /** Names of the sheets that are hidden in Excel; they are not read. */
  hidden: string[];
}

export const isWorkbook = (file: OfficeFile) => file.names.includes('xl/workbook.xml');

// Private characters stand for the marks until the text itself was searched for "[u]".
const MARKS = { u: ['\uE000', '\uE001'], b: ['\uE002', '\uE003'] } as const;
const OPEN_AND_CLOSE = /\uE001\uE000|\uE003\uE002/g;

const RICH_TEXT = /<((?:\w+:)?)(si|is)>([\s\S]*?)<\/\1\2>/g;
const RICH_RUN = /<((?:\w+:)?)r>([\s\S]*?)<\/\1r>/g;
const RUN_TEXT = /(<(?:\w+:)?t(?:\s[^>]*)?>)([^<]*)(<\/)/;

const hasFormat = (run: string, tag: 'u' | 'b') => {
  const [element] = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?/?>`).exec(run) ?? [];
  return element !== undefined && !/val="(?:none|0|false)"/.test(element);
};

/** The library drops the format of single words. A format that all of the text has belongs to the cell, not to the text. */
export function markRichText(xml: string): string {
  return xml.replace(RICH_TEXT, (whole, _prefix, _tag, content: string) => {
    const runs = [...content.matchAll(RICH_RUN)].map(([run]) => run);
    const written = runs.filter((run) => RUN_TEXT.exec(run)?.[2].trim());
    const isPartial = (tag: 'u' | 'b') => {
      const count = written.filter((run) => hasFormat(run, tag)).length;
      return count > 0 && count < written.length;
    };
    const tags = (['u', 'b'] as const).filter(isPartial);
    if (tags.length === 0) return whole;
    return whole.replace(RICH_RUN, (run) =>
      run.replace(RUN_TEXT, (text, open: string, value: string, close: string) => {
        const [, before, word, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(value)!;
        if (!word) return text;
        const marked = tags.reduce((inner, tag) => (hasFormat(run, tag) ? MARKS[tag][0] + inner + MARKS[tag][1] : inner), word);
        return open + before + marked + after + close;
      })
    );
  });
}

/** Excel shows "#N/A"; the library would leave the cell empty without a word. */
const showErrors = (xml: string) => xml.replace(/(<(?:\w+:)?c\s[^>]*?\bt=")e"/g, '$1str"');
const CELL_ERROR = /^#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|SPILL!|CALC!|FIELD!|BLOCKED!|CONNECT!|GETTING_DATA)$/;

function columnNumber(letters: string): number {
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
}

function checkSize(xml: string) {
  let rows = 0;
  let columns = 0;
  for (const [, attributes] of xml.matchAll(/<(?:\w+:)?c(\s[^<>]*)>/g)) {
    const [, letters, row] = (attributes.endsWith('/') ? null : /\sr="([A-Z]+)(\d+)"/.exec(attributes)) ?? [];
    if (!letters) continue;
    rows = Math.max(rows, Number(row));
    columns = Math.max(columns, columnNumber(letters));
  }
  if (rows * columns > MAX_CELLS) {
    throw new OfficeFileError('Trang tính quá lớn. Hãy xóa các ô nằm xa bảng dữ liệu, hoặc chép bảng sang file mới.');
  }
}

/** General, "0" and Text show a number as it is. */
const PLAIN_FORMATS = [undefined, 0, 1, 49];

function readCell(
  cell: { value: unknown; formatId?: number; format?: string } | null | undefined
): SheetCell {
  const value = cell?.value;
  if (value === null || value === undefined) return { text: '', problem: null, hasLiteralMarks: false };
  if (value instanceof Date) {
    return { text: '', problem: 'Excel đã đổi ô này thành ngày giờ, không còn chữ gốc.', hasLiteralMarks: false };
  }
  const raw = typeof value === 'boolean' ? String(value).toUpperCase() : String(value).replace(/_x000D_|\r/g, '').normalize('NFC');
  if (CELL_ERROR.test(raw.trim())) return { text: '', problem: `Ô bị lỗi ${raw.trim()} trong Excel.`, hasLiteralMarks: false };
  const isPlain = cell!.format === undefined ? PLAIN_FORMATS.includes(cell!.formatId) : /^(General|0|@)$/.test(cell!.format);
  const isRounded = cell!.formatId === 1 && !Number.isInteger(value);
  const text = raw
    .replace(OPEN_AND_CLOSE, '')
    .replace(/\uE000/g, '[u]')
    .replace(/\uE001/g, '[/u]')
    .replace(/\uE002/g, '[b]')
    .replace(/\uE003/g, '[/b]')
    .trim();
  return {
    text,
    problem:
      typeof value === 'number' && (!isPlain || isRounded)
        ? `Ô số có định dạng riêng: web đọc được "${text}", có thể khác với chữ thấy trong Excel.`
        : null,
    hasLiteralMarks: /\[\/?[ub]\]/.test(raw),
  };
}

/** The visible sheets of an Excel file. `keepMarks`: underlined and bold words become [u] and [b]. */
export async function readXlsx(file: OfficeFile, { keepMarks }: { keepMarks: boolean }): Promise<Workbook> {
  // Pictures and the like stay packed.
  const names = file.names.filter((name) => /\.(xml|rels)$/i.test(name) && !/^(xl\/(media|drawings|charts)|docProps|customXml)\//.test(name));
  const parts = file.unpack(names, MAX_XLSX_XML_BYTES);
  for (const name of names) {
    const isSheet = /^xl\/worksheets\/[^/]+\.xml$/i.test(name);
    let xml = decodeXml(parts[name]);
    if (!isSheet && !/sharedStrings\.xml$/i.test(name)) continue;
    if (isSheet) {
      checkSize(xml);
      xml = showErrors(xml);
    }
    parts[name] = strToU8(keepMarks ? markRichText(xml) : xml);
  }

  const book = parseXml(parts['xl/workbook.xml']);
  const hidden = [...book.getElementsByTagNameNS('*', 'sheet')]
    .filter((sheet) => /hidden/i.test(sheet.getAttribute('state') ?? ''))
    .map((sheet) => sheet.getAttribute('name') ?? '');

  // Not compressed: the library unpacks it again right away.
  const read = await readWorkbook(zipSync(parts, { level: 0 }), { detailed: true }).catch(() => {
    throw new OfficeFileError(DAMAGED);
  });
  return {
    hidden,
    sheets: read
      .filter(({ sheet }) => !hidden.includes(sheet))
      .map(({ sheet, cells, mergedCells }) => ({
        name: sheet,
        rows: cells
          .map((row, index) => ({ line: index + 1, cells: Array.from(row, readCell) }))
          .filter((row) => row.cells.some((cell) => cell.text || cell.problem)),
        merged: (mergedCells ?? []).map(([[top, left], [bottom, right]]) => ({
          rows: [top, bottom],
          columns: [left - 1, right - 1],
        })),
      })),
  };
}
