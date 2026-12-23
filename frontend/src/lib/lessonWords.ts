// LỊCH SỬ THAY ĐỔI
// 2026-12-23: cleanText bỏ ký tự ẩn khi copy từ web (U+200B, U+2060, U+FEFF)
// 2026-12-23: tạo file

import type { LessonWord } from '@/types/api';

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
 * compared and stored. U+200C and U+200D are kept: some languages spell words with them.
 */
export function cleanText(text: string): string {
  return text.replace(/[\u200B\u2060\uFEFF]/g, '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Two words with the same key count as repeated, like in the backend. */
export function wordKey(word: LessonWord): string {
  return JSON.stringify([word.text, word.reading ?? '', word.meaningVi].map(cleanText));
}
