// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, tìm và vẽ công thức trong chữ của quiz; chèn mẫu công thức vào ô đang gõ

import katex from 'katex';

/** A piece of a quiz text. `start` and `end` are where it stands in that text, with its `$` signs. */
export interface TextPiece {
  /** Null for a formula. */
  text: string | null;
  /** What is between the `$` signs; empty for a text. */
  tex: string;
  /** On a line of its own. */
  isBlock: boolean;
  start: number;
  end: number;
}

const isDigit = (char: string | undefined) => char !== undefined && char >= '0' && char <= '9';
const isInk = (char: string | undefined) => char !== undefined && /\S/.test(char);
const isBlankText = (text: string) => !/\S/.test(text);

/** Where the formula that begins with the `$` at `start` ends, or -1. */
function findClosing(source: string, start: number): number {
  for (let i = start + 1; i < source.length && source[i] !== '\n'; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === '$' && isInk(source[i - 1]) && !isDigit(source[i + 1])) return i;
  }
  return -1;
}

/** The content of a `$$...$$` that begins at `start` and has its lines for itself, or null. */
function readBlock(source: string, start: number): string | null {
  if (!isBlankText(source.slice(source.lastIndexOf('\n', start - 1) + 1, start))) return null;
  const tex = /^(?:\\[^]|[^$\\])+/.exec(source.slice(start + 2))?.[0];
  if (!tex || isBlankText(tex) || /\n[^\S\n]*\n/.test(tex)) return null;
  const end = start + 2 + tex.length;
  return /^\$\$[^\S\n]*(?:\n|$)/.test(source.slice(end)) ? tex : null;
}

/**
 * Finds `$...$` and `$$...$$`. Strict, because quizzes also have prices: no digit before the opening `$` or after the
 * closing one, no space inside next to them, all on one line. Everything else stays as it was written, except that `\$`
 * is always a dollar sign.
 */
export function splitFormulas(source: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  let text = '';
  let textStart = 0;
  const addText = (end: number) => {
    if (text) pieces.push({ text, tex: '', isBlock: false, start: textStart, end });
    text = '';
  };

  let i = 0;
  while (i < source.length) {
    if (source.startsWith('\\$', i)) {
      text += '$';
      i += 2;
    } else if (source.startsWith('$$', i)) {
      const tex = readBlock(source, i);
      if (tex === null) {
        text += '$$';
        i += 2;
        continue;
      }
      // A block starts a new line by itself: the line breaks around it would leave empty lines.
      text = text.replace(/\n?[^\S\n]*$/, '');
      addText(i);
      const start = i;
      i += tex.length + 4;
      pieces.push({ text: null, tex, isBlock: true, start, end: i });
      i += /^[^\S\n]*\n?/.exec(source.slice(i))![0].length;
      textStart = i;
    } else {
      const closing = source[i] === '$' && !isDigit(source[i - 1]) && isInk(source[i + 1]) ? findClosing(source, i) : -1;
      if (closing < 0) {
        text += source[i++];
        continue;
      }
      addText(i);
      pieces.push({ text: null, tex: source.slice(i + 1, closing), isBlock: false, start: i, end: closing + 1 });
      i = closing + 1;
      textStart = i;
    }
  }
  addText(i);
  return pieces;
}

const formulasOf = (source: string) => splitFormulas(source).filter(({ text }) => text === null);

export const hasFormulas = (source: string) => source.includes('$') && formulasOf(source).length > 0;

// `trust` off: no links, pictures or attributes. The limits stop sizes that cover the page and macros that never end.
const OPTIONS = { trust: false, maxSize: 10, maxExpand: 100, strict: 'ignore', errorColor: 'inherit' } as const;

/** HTML made by KaTeX, in which the formula itself is escaped. Null when it cannot be drawn at all. */
export function formulaHtml(tex: string, isBlock: boolean): string | null {
  try {
    return katex.renderToString(tex, { ...OPTIONS, displayMode: isBlock, throwOnError: false });
  } catch {
    // Some errors are thrown all the same: thousands of nested braces overflow the stack.
    return null;
  }
}

const isDrawable = ({ tex, isBlock }: TextPiece) => {
  try {
    katex.renderToString(tex, { ...OPTIONS, displayMode: isBlock, throwOnError: true });
    return true;
  } catch {
    return false;
  }
};

/** What an author should know about the formulas of a text. It can be saved all the same. */
export function findFormulaProblem(source: string): string | null {
  if (!source.includes('$')) return null;
  const pieces = splitFormulas(source);
  const broken = pieces.find((piece) => piece.text === null && !isDrawable(piece));
  if (broken) {
    const tex = broken.tex.trim();
    return `Công thức "${tex.length > 40 ? `${tex.slice(0, 40)}…` : tex}" viết chưa đúng, người học sẽ thấy nguyên mã.`;
  }
  const isMisplaced = pieces.some(
    ({ text, start, end }) => text !== null && /\$\$[^$]+\$\$/.test(source.slice(start, end).replace(/\\\$/g, ''))
  );
  return isMisplaced ? 'Công thức $$...$$ phải đứng riêng một dòng. Trong dòng chữ thì dùng $...$.' : null;
}

/** A button of the editor. `tex` goes in at the cursor, `|` stands for the text that is selected. */
export interface FormulaTemplate {
  name: string;
  /** Drawn on the button. */
  sign: string;
  tex: string;
  /** Applies to what is before it: outside a formula that is the number before the cursor, or else an x. */
  needsBase?: true;
}

export const FORMULA_TEMPLATES: FormulaTemplate[] = [
  { name: 'Phân số', sign: '\\frac{a}{b}', tex: '\\frac{|}{}' },
  { name: 'Lũy thừa', sign: 'x^n', tex: '|^{}', needsBase: true },
  { name: 'Căn', sign: '\\sqrt{x}', tex: '\\sqrt{|}' },
  { name: 'Nhân', sign: '\\times', tex: '|\\times ' },
  { name: 'Chia', sign: '\\div', tex: '|\\div ' },
  { name: 'Nhỏ hơn hoặc bằng', sign: '\\le', tex: '|\\le ' },
  { name: 'Lớn hơn hoặc bằng', sign: '\\ge', tex: '|\\ge ' },
  { name: 'Khác', sign: '\\ne', tex: '|\\ne ' },
  { name: 'Cộng trừ', sign: '\\pm', tex: '|\\pm ' },
  { name: 'Số pi', sign: '\\pi', tex: '|\\pi ' },
  { name: 'Góc', sign: '\\widehat{A}', tex: '\\widehat{|}' },
  { name: 'Độ', sign: '^\\circ', tex: '|^\\circ ', needsBase: true },
  { name: 'Tam giác', sign: '\\triangle', tex: '|\\triangle ' },
  { name: 'Song song', sign: '\\parallel', tex: '|\\parallel ' },
  { name: 'Vuông góc', sign: '\\perp', tex: '|\\perp ' },
];

/**
 * How to put a template into a text of which `start` to `end` is selected: `insert` replaces `from` to `end`, and the
 * cursor goes to `cursor`. Outside a formula it brings its own `$` signs.
 */
export function insertTemplate(value: string, start: number, end: number, { tex, needsBase }: FormulaTemplate) {
  // With something at the cursor: an unfinished "$2 $" is no formula yet, but will be one.
  const isInside = formulasOf(`${value.slice(0, start)}x${value.slice(end)}`).some(
    (formula) => formula.start < start && start < formula.end
  );
  const selected = value.slice(start, end);
  const place = (from: number, insert: string) => {
    const gap = insert.indexOf('{}');
    return { from, insert, cursor: from + (gap < 0 ? insert.length : gap + 1) };
  };
  if (isInside) return place(start, tex.replace('|', () => selected));

  const number = needsBase && !selected ? /\d+(?:[.,]\d+)?$/.exec(value.slice(0, start))?.[0] ?? '' : '';
  const base = selected.trim() || number || (needsBase ? 'x' : '');
  const from = start - number.length;
  const formula = `$${tex.replace('|', () => base).trim()}$`;
  // Next to a digit a `$` is a price, so it may need a space there.
  const isFound = (insert: string) => {
    const at = from + insert.indexOf('$');
    return formulasOf(value.slice(0, from) + insert + value.slice(end)).some(
      (found) => found.start === at && found.end === at + formula.length
    );
  };
  const choices = [formula, ` ${formula}`, `${formula} `, ` ${formula} `];
  return place(from, choices.find(isFound) ?? choices[3]);
}
