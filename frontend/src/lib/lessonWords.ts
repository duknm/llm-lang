// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm cleanWord (chuyển từ LessonWordsEditor) để nhập chương từ file dùng chung
// 2026-12-24: từ không có phiên âm không còn được ghép chỉ theo chữ; U+0085 là khoảng trắng; id null như không có id
// 2026-12-24: thêm matchSavedWords: tìm từ đã lưu cho từng dòng, biết từ nào sẽ bị xóa
// 2026-12-23: cleanText bỏ ký tự ẩn khi copy từ web (U+200B, U+2060, U+FEFF)
// 2026-12-23: tạo file

import type { LessonWord, ManageLessonWord } from '@/types/api';

export const MAX_WORDS = 200;

/** Same limits as UpsertLessonWordRequestValidator. */
export const WORD_LIMITS: Record<keyof LessonWord, number> = {
  text: 200,
  textAlt: 200,
  reading: 200,
  meaningVi: 300,
  example: 500,
};

/**
 * One line, trimmed, composed (NFC) and without invisible characters copied from web pages: the form in which words are
 * compared and stored. U+200C and U+200D are kept: some languages spell words with them. U+0085 is a space in .NET, but
 * not in \s.
 */
export function cleanText(text: string): string {
  return text.replace(/[\u200B\u2060\uFEFF]/g, '').normalize('NFC').replace(/[\s\u0085]+/g, ' ').trim();
}

/** The word as it is saved: what the editor sends, and what is read from a file. */
export function cleanWord(word: { [Column in keyof LessonWord]?: string | null }): LessonWord {
  const clean = (text?: string | null) => cleanText(text ?? '');
  return {
    text: clean(word.text),
    textAlt: clean(word.textAlt) || null,
    reading: clean(word.reading) || null,
    meaningVi: clean(word.meaningVi),
    example: clean(word.example) || null,
  };
}

/** Two words with the same key count as repeated, like in the backend. */
export function wordKey(word: LessonWord): string {
  return JSON.stringify([word.text, word.reading ?? '', word.meaningVi].map(cleanText));
}

/**
 * Gives every row the id of the saved word it continues, and tells which saved words are left out: saving deletes them
 * together with the learners' review cards. Rows without an id, such as imported ones, are matched by content, from the
 * most to the least exact, and each saved word is used once. Same rules as MatchStored in LessonWordManageService.cs;
 * both sides run word-match-cases.json.
 */
export function matchSavedWords(
  saved: ManageLessonWord[],
  rows: ManageLessonWord[]
): { words: ManageLessonWord[]; removed: ManageLessonWord[] } {
  const unused = new Set(saved);
  const matches = rows.map((row) => {
    const match = row.id == null ? undefined : [...unused].find((word) => word.id === row.id);
    if (match) unused.delete(match);
    return match;
  });

  const matchBy = (keyOf: (word: LessonWord) => string[], canMatch = (_: LessonWord) => true) =>
    rows.forEach((row, index) => {
      if (matches[index] || row.id != null || !canMatch(row)) return;
      const key = JSON.stringify(keyOf(row).map(cleanText));
      const match = [...unused].find((word) => JSON.stringify(keyOf(word).map(cleanText)) === key);
      if (!match) return;
      matches[index] = match;
      unused.delete(match);
    });
  // Text and reading may repeat with another meaning, so all three are compared first.
  matchBy((word) => [word.text, word.reading ?? '', word.meaningVi]);
  // Without a reading, only the text would be left to compare: "bank" (money) is not "bank" (seat).
  matchBy((word) => [word.text, word.reading ?? ''], (word) => cleanText(word.reading ?? '') !== '');
  matchBy((word) => [word.text, word.meaningVi]);

  return { words: rows.map((row, index) => ({ ...row, id: matches[index]?.id ?? row.id ?? undefined })), removed: [...unused] };
}
