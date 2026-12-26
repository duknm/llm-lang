// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file, chọn dạng chữ để hiện (giản thể / phồn thể)

import type { Language, WordForm } from '@/types/api';

type TextLanguage = Pick<Language, 'code' | 'direction' | 'fontFamily' | 'textAltLang' | 'textAltFontFamily'>;

/**
 * The written forms of a word to show, the main one first. Never empty: a word without a second form shows the only one
 * it has. No choice, or one that this page does not know, shows both.
 */
export function shownForms(
  word: { text: string; textAlt: string | null },
  form: WordForm | undefined
): { text: string; isAlt: boolean }[] {
  const main = { text: word.text, isAlt: false };
  if (!word.textAlt || word.textAlt === word.text) return [main];
  const alt = { text: word.textAlt, isAlt: true };
  if (form === 'Text') return [main];
  if (form === 'TextAlt') return [alt];
  return [main, alt];
}

/** The language as `textAlt` is written in it: same language, own lang attribute and font. */
export function textAltLanguage<T extends TextLanguage>(language: T): T {
  return {
    ...language,
    code: language.textAltLang ?? language.code,
    fontFamily: language.textAltFontFamily ?? language.fontFamily,
  };
}

/** The names of both written forms, or null when the language has no choice of form. */
export function wordFormNames(language: Language | null | undefined): { text: string; textAlt: string } | null {
  return language?.textName && language.textAltName ? { text: language.textName, textAlt: language.textAltName } : null;
}
