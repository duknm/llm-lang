// LỊCH SỬ THAY ĐỔI
// 2026-12-29: thêm halfWidth để so nhãn viết bằng chữ rộng
// 2026-12-28: tạo file

import type { Run, TextStyle } from '@/lib/docxFile';

export const plainText = (runs: Run[]) => runs.map((run) => run.text).join('');

/** "Ａ．" as "A.", to find labels in Chinese and Japanese text. The length stays the same, so positions do too. */
export const halfWidth = (text: string) =>
  text.replace(/[\uFF01-\uFF5E]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));

export function sliceRuns(runs: Run[], from: number, to = Infinity): Run[] {
  let position = 0;
  return runs.flatMap((run) => {
    const start = position;
    position += run.text.length;
    const text = run.text.slice(Math.max(from - start, 0), Math.max(to - start, 0));
    return text ? [{ ...run, text }] : [];
  });
}

/**
 * The format of the letters, `null` when they do not all have the same one. Spaces and punctuation are left out: they
 * are easily missed when text is selected.
 */
export function commonStyle<K extends keyof TextStyle>(runs: Run[], kind: K): TextStyle[K] | null | undefined {
  const lettered = runs.filter((run) => /[\p{L}\p{N}]/u.test(run.text));
  const values = new Set((lettered.length > 0 ? lettered : runs.filter((run) => run.text.trim())).map((run) => run[kind]));
  if (values.size === 0) return undefined;
  return values.size === 1 ? [...values][0] : null;
}

interface Char {
  char: string;
  bold: boolean;
  underline: boolean;
}

/** Marks go around words, not around the spaces at their edges. */
function trimMarks(chars: Char[], kind: 'bold' | 'underline') {
  const isBlank = chars.map(({ char }) => /\s/.test(char));
  let previous = false;
  const before = chars.map((char, i) => (isBlank[i] ? previous : (previous = char[kind])));
  let next = false;
  for (let i = chars.length - 1; i >= 0; i--) {
    if (isBlank[i]) chars[i][kind] &&= before[i] && next;
    else next = chars[i][kind];
  }
}

/** Blanks to fill in are often drawn by underlining spaces or a tab between plain words. */
function drawBlanks(chars: Char[]): Char[] {
  const result: Char[] = [];
  for (let i = 0; i < chars.length; ) {
    let end = i;
    while (end < chars.length && chars[end].underline && /[^\S\n]/.test(chars[end].char)) end++;
    const isBlank =
      (end - i >= 3 || chars.slice(i, end).some(({ char }) => char === '\t')) &&
      !chars[i - 1]?.underline &&
      !chars[end]?.underline;
    if (isBlank) result.push(...[...' ______ '].map((char) => ({ char, bold: false, underline: false })));
    else result.push(...chars.slice(i, Math.max(end, i + 1)));
    i = Math.max(end, i + 1);
  }
  return result;
}

/** The text with [u] and [b] around its underlined and bold parts, in the form in which the quiz keeps it. */
export function toMarked(runs: Run[], { bold = true, underline = true } = {}): string {
  const chars = drawBlanks(
    runs.flatMap((run) =>
      [...run.text].map((char) => ({ char, bold: bold && run.bold, underline: underline && run.underline }))
    )
  );
  trimMarks(chars, 'bold');
  trimMarks(chars, 'underline');

  let text = '';
  let isBold = false;
  let isUnderlined = false;
  for (const next of [...chars, { char: '', bold: false, underline: false }]) {
    if (isUnderlined && (!next.underline || next.bold !== isBold)) {
      text += '[/u]';
      isUnderlined = false;
    }
    if (isBold && !next.bold) text += '[/b]';
    if (!isBold && next.bold) text += '[b]';
    isBold = next.bold;
    if (!isUnderlined && next.underline) {
      text += '[u]';
      isUnderlined = true;
    }
    text += next.char;
  }
  return text
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
}
