// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

import { findDocument, readDocx } from '@/lib/docxFile';
import { questionSheets, readExamSheet } from '@/lib/examSheet';
import { readExamText } from '@/lib/examText';
import { MAX_EXAM_FILE_BYTES } from '@/lib/importedExam';
import type { ImportedExam } from '@/lib/importedExam';
import { OfficeFileError, openOfficeFile } from '@/lib/officeFile';
import { isWorkbook, readXlsx } from '@/lib/xlsxFile';

export interface ExamFile {
  /** Sheets with questions, to choose from. Empty for a Word file. */
  sheets: string[];
  /** `sheet`: one of `sheets`, the first one when left out. */
  read(sheet?: string): ImportedExam;
}

const NO_QUESTIONS = 'Không tìm thấy câu hỏi nào trong file này. Hãy xem cách trình bày trong file mẫu.';

/**
 * Opens an exam written in Word or Excel; what kind it is depends on its content, not on its name. Everything that needs
 * the zip and Excel libraries starts here, so that learners do not download them.
 */
export async function openExamFile(bytes: Uint8Array): Promise<ExamFile> {
  if (bytes.length > MAX_EXAM_FILE_BYTES) throw new OfficeFileError('File quá lớn, tối đa 10 MB.');
  const office = openOfficeFile(bytes);
  const check = (exam: ImportedExam) => {
    if (exam.questions.length + exam.unreadable.length === 0) throw new OfficeFileError(NO_QUESTIONS);
    return exam;
  };

  if (isWorkbook(office)) {
    const book = await readXlsx(office, { keepMarks: true });
    const sheets = questionSheets(book);
    if (sheets.length === 0) {
      throw new OfficeFileError('Không trang tính nào có đủ cột "Câu hỏi" và "Đáp án". Hãy xem cách trình bày trong file mẫu.');
    }
    return { sheets, read: (sheet = sheets[0]) => check(readExamSheet(book, sheet)) };
  }
  if (!findDocument(office)) throw new OfficeFileError('Đây không phải file Word (.docx) hay Excel (.xlsx).');
  const exam = check(readExamText(readDocx(office)));
  return { sheets: [], read: () => exam };
}
