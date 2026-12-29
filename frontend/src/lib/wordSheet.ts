// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

import { OfficeFileError, openOfficeFile } from '@/lib/officeFile';
import type { WordRecord } from '@/lib/wordCsv';
import { isWorkbook, readXlsx } from '@/lib/xlsxFile';

export interface WordSheet {
  name: string;
  records: WordRecord[];
}

/** The visible sheets of an Excel file that hold anything. Comes with the Excel library: import it only when needed. */
export async function openWordSheets(bytes: Uint8Array): Promise<WordSheet[]> {
  const office = openOfficeFile(bytes);
  if (!isWorkbook(office)) throw new OfficeFileError('Đây không phải file Excel (.xlsx).');
  const { sheets, hidden } = await readXlsx(office, { keepMarks: false });
  const filled = sheets.filter(({ rows }) => rows.length > 0);
  if (filled.length === 0) {
    throw new OfficeFileError(
      `File này không có dữ liệu.${hidden.length > 0 ? ` Trang tính đang ẩn không được đọc: ${hidden.join(', ')}.` : ''}`
    );
  }
  return filled.map(({ name, rows }) => ({
    name,
    records: rows.map(({ line, cells }) => ({
      line,
      cells: cells.map(({ text }) => text),
      cellProblems: cells.map(({ problem }) => problem),
    })),
  }));
}
