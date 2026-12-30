// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hình ![mô tả](/images/...) là một phần riêng: dấu $ trong mô tả không thành công thức, không chèn công thức vào giữa hình
// 2026-12-30: chèn mẫu không làm hỏng công thức nào, tự đóng công thức đang gõ hoặc báo lý do; công thức không vượt dòng; nhắc chữ số sát dấu $; hết chậm với nhiều dấu $ lẻ
// 2026-12-30: tạo file, tìm và vẽ công thức trong chữ của quiz; chèn mẫu công thức vào ô đang gõ

import katex from 'katex';
import { findPictures } from '@/lib/pictures';
import type { Picture } from '@/lib/pictures';

/** A piece of a quiz text. `start` and `end` are where it stands in that text, with its `$` signs or as `![...](...)`. */
export interface TextPiece {
  /** Null for a formula and for a picture. */
  text: string | null;
  picture?: Picture;
  /** What is between the `$` signs; empty for a text. */
  tex: string;
  /** On a line of its own. */
  isBlock: boolean;
  start: number;
  end: number;
}

const isDigit = (char: string | undefined) => char !== undefined && char >= '0' && char <= '9';
const isInk = (char: string | undefined) => char !== undefined && /\S/.test(char);
/** Stands for every character of a picture while formulas are looked for: none can begin, end or go on in one. */
const HOLE = '\uFFFC';
/** No formula goes on after it, except one between `$$`. */
const END = /[\n\uFFFC]/;
const isBlankText = (text: string) => !/\S/.test(text);

/** Where the formula that begins with the `$` at `start` ends, or -1. */
function findClosing(source: string, start: number): number {
  for (let i = start + 1; i < source.length && source[i] !== '\n' && source[i] !== HOLE; i++) {
    // An escaped line break is still one.
    if (source[i] === '\\' && source[i + 1] !== '\n') i++;
    else if (source[i] === '$' && isInk(source[i - 1]) && !isDigit(source[i + 1])) return i;
  }
  return -1;
}

/** The content of a `$$...$$` that begins at `start` and has its lines for itself, or null. */
function readBlock(source: string, start: number): string | null {
  for (let i = start - 1; i >= 0 && source[i] !== '\n'; i--) {
    if (isInk(source[i])) return null;
  }
  const tex = /^(?:\\[^]|[^$\\])+/.exec(source.slice(start + 2))?.[0];
  if (!tex || tex.includes(HOLE) || isBlankText(tex) || /\n[^\S\n]*\n/.test(tex)) return null;
  const end = start + 2 + tex.length;
  return /^\$\$[^\S\n]*(?:\n|$)/.test(source.slice(end)) ? tex : null;
}

/**
 * Finds pictures, `$...$` and `$$...$$`. Pictures come first: a `$` in a description is only a sign. Formulas are strict,
 * because quizzes also have prices: no digit before the opening `$` or after the closing one, no space inside next to
 * them, all on one line. Everything else stays as it was written, except that `\$` is always a dollar sign.
 */
export function splitFormulas(original: string): TextPiece[] {
  const pictures = findPictures(original);
  let source = original;
  for (const { start, end } of pictures) source = source.slice(0, start) + HOLE.repeat(end - start) + source.slice(end);
  const pieces: TextPiece[] = [];
  let text = '';
  let textStart = 0;
  const addText = (end: number) => {
    if (text) pieces.push({ text, tex: '', isBlock: false, start: textStart, end });
    text = '';
  };

  /** No `$` before it has a closing one: looking again for each of them would take very long in a long text. */
  let unpairedUntil = 0;
  let i = 0;
  while (i < source.length) {
    if (pictures[0]?.start === i) {
      const { path, alt, start, end } = pictures.shift()!;
      addText(i);
      pieces.push({ text: null, picture: { path, alt }, tex: '', isBlock: false, start, end });
      textStart = i = end;
    } else if (source.startsWith('\\$', i)) {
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
      const canOpen = source[i] === '$' && i >= unpairedUntil && !isDigit(source[i - 1]) && isInk(source[i + 1]);
      const closing = canOpen ? findClosing(source, i) : -1;
      if (closing < 0) {
        if (canOpen) {
          const length = source.slice(i).search(END);
          unpairedUntil = length < 0 ? source.length : i + length;
        }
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

const formulasOf = (source: string) => splitFormulas(source).filter(({ text, picture }) => text === null && !picture);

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

/** "2$x$" is no formula only because of the digit. Without a letter or a command inside it is about prices: "5$-10$". */
const isTooCloseToDigit = (text: string) =>
  [...text.matchAll(/\$([^\s$]+)(?=\$)/g)].some(
    ({ 0: match, 1: inner, index }) => /[A-Za-z\\]/.test(inner) && (isDigit(text[index - 1]) || isDigit(text[index + match.length + 1]))
  );

/** What an author should know about the formulas of a text. It can be saved all the same. */
export function findFormulaProblem(source: string): string | null {
  if (!source.includes('$')) return null;
  const pieces = splitFormulas(source);
  const broken = pieces.find((piece) => piece.text === null && !piece.picture && !isDrawable(piece));
  if (broken) {
    const tex = broken.tex.trim();
    return `Công thức "${tex.length > 40 ? `${tex.slice(0, 40)}…` : tex}" viết chưa đúng, người học sẽ thấy nguyên mã.`;
  }
  const texts = pieces.filter(({ text }) => text !== null).map(({ start, end }) => source.slice(start, end).replace(/\\\$/g, ' '));
  if (texts.some((text) => /\$\$[^$]+\$\$/.test(text))) {
    return 'Công thức $$...$$ phải đứng riêng một dòng. Trong dòng chữ thì dùng $...$.';
  }
  return texts.some(isTooCloseToDigit) ? 'Chữ số đứng sát dấu $ nên web coi là giá tiền. Đưa chữ số vào trong: $2x$.' : null;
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

/** Replaces `from` to `to` with `insert`, and the cursor goes to `cursor`. Or why nothing may be changed. */
export type TemplateChange = { from: number; to: number; insert: string; cursor: number } | { refusal: string };

const REFUSALS = {
  picture: 'Không chèn được công thức vào giữa hình. Hãy đặt con trỏ trước hoặc sau hình.',
  cut: 'Phần bôi đen cắt ngang hoặc gồm cả công thức khác. Hãy bôi đen chữ thường, hoặc đúng một công thức.',
  lines: 'Công thức trong dòng không xuống dòng được. Hãy bôi đen chữ trong một dòng.',
  dollar: 'Dấu $ phía trước chưa có cặp. Nếu là giá tiền thì viết \\$ rồi chèn lại.',
  broken: 'Không chèn được ở đây vì công thức sẽ viết sai. Hãy đặt con trỏ ở chỗ khác.',
};

/** Where the text between the `$` signs of a formula begins and ends. */
const texRange = ({ start, end, isBlock }: TextPiece) => (isBlock ? [start + 2, end - 2] : [start + 1, end - 1]);

/** A word means that a `$` before it was a price: "Giá $5 và", but not "$2 + \alpha". */
const hasWord = (text: string) => /\p{L}{2}/u.test(text.replace(/\\[a-zA-Z]+/g, ' '));

/** The template around `base`, and where the cursor goes in it: to the first gap that is left. */
function fillTemplate(tex: string, base: string) {
  const [before, after] = tex.split('|');
  const gap = after.indexOf('{}');
  const body = before + base + after;
  if (!base && before.endsWith('{')) return { body, cursor: before.length };
  return { body, cursor: gap < 0 ? body.length : before.length + base.length + gap + 1 };
}

/**
 * Puts a template into a text of which `start` to `end` is selected: into the formula there, which is closed if the line
 * ends before its second `$`, or else as a new one. Every way is tried on the text itself, and only taken when the
 * template ends up in a formula that can be drawn and all other formulas stay as they are.
 */
export function insertTemplate(value: string, start: number, end: number, { tex, needsBase }: FormulaTemplate): TemplateChange {
  const pieces = splitFormulas(value);
  const formulas = pieces.filter(({ text, picture }) => text === null && !picture);
  const trimSelection = () => {
    const selected = value.slice(start, end);
    if (isBlankText(selected)) return;
    start += selected.length - selected.trimStart().length;
    end -= selected.length - selected.trimEnd().length;
  };
  trimSelection();

  if (pieces.some((p) => p.picture && (start === end ? p.start < start && start < p.end : p.start < end && start < p.end))) {
    return { refusal: REFUSALS.picture };
  }

  /** The formula that is changed, if there already is one. */
  const own = formulas.find((f) => (start === end ? f.start < start && start < f.end : f.start < end && start < f.end));
  if (own) {
    const [first, last] = texRange(own);
    if (start === end) start = end = Math.min(Math.max(start, first), last);
    else if (start === own.start && end === own.end) [start, end] = [first, last];
    else if (start < first || last < end) return { refusal: REFUSALS.cut };
    trimSelection();
  }
  const selected = value.slice(start, end);

  /** `at` is where the template begins in `insert`. */
  const fits = (from: number, insert: string, at: number, body: string, isNew: boolean) => {
    const moved = insert.length - (end - from);
    const after = formulasOf(value.slice(0, from) + insert + value.slice(end));
    const found = after.find((f) => {
      const [first, last] = texRange(f);
      return isNew ? first === from + at && last === first + body.length : first <= from && from + at + body.length <= last;
    });
    if (!found || (own && (found.start !== own.start || found.end !== own.end + moved))) return false;
    if (!own && !isNew && hasWord(value.slice(found.start, from))) return false;
    const isKept = (f: TextPiece) => {
      const shift = f.end <= from ? 0 : moved;
      return after.some((a) => a.start === f.start + shift && a.end === f.end + shift && a.isBlock === f.isBlock);
    };
    return formulas.every((f) => f === own || isKept(f)) && (isDrawable(found) || (own !== undefined && !isDrawable(own)));
  };

  // Into a formula, also one that is only being typed: "$2 $" and "$2" are none yet.
  const inside = fillTemplate(tex, selected);
  // Right before the closing $ a space would end the formula, and without it the next letter would join the command.
  const ways = tex.endsWith(' ') ? [inside, fillTemplate(`${tex.trimEnd()}{}`, selected)].map(({ body }) => ({ body, cursor: body.length })) : [inside];
  const lineEnd = value.indexOf('\n', end);
  const isLineOver = isBlankText(value.slice(end, lineEnd < 0 ? undefined : lineEnd));
  for (const closing of !own && isLineOver ? ['', '$', '$$'] : ['']) {
    for (const { body, cursor } of ways) {
      if (fits(start, body + closing, 0, body, false)) return { from: start, to: end, insert: body + closing, cursor: start + cursor };
    }
  }
  if (own) return { refusal: REFUSALS.broken };
  if (selected.includes('\n')) return { refusal: REFUSALS.lines };

  // A new one, which brings its own $ signs.
  const number = needsBase && !selected ? /\d+(?:[.,]\d+)?$/.exec(value.slice(0, start))?.[0] ?? '' : '';
  const from = start - number.length;
  const { body, cursor } = fillTemplate(tex.trimEnd(), selected.trim() || number || (needsBase ? 'x' : ''));
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const isBesideBlock = formulas.some((f) => f.isBlock && (f.end <= start ? f.end > lineStart : f.start < (lineEnd < 0 ? Infinity : lineEnd)));
  // A block needs its line for itself. Next to a digit a $ is a price, so it may need a space there.
  for (const [before, after] of isBesideBlock ? [['\n', ''], ['', '\n'], ['\n', '\n']] : [['', ''], [' ', ''], ['', ' '], [' ', ' ']]) {
    const insert = `${before}$${body}$${after}`;
    const at = before.length + 1;
    if (!fits(from, insert, at, body, true)) continue;
    // Without a gap to fill, after the formula and the space that belongs to it.
    const behind = insert.length - (after === '\n' ? 1 : 0);
    return { from, to: end, insert, cursor: from + (cursor === body.length ? behind : at + cursor) };
  }
  const isUnpaired = pieces.some(
    (piece) => piece.text !== null && value.slice(Math.max(piece.start, lineStart), Math.min(piece.end, end)).replace(/\\\$/g, '').includes('$')
  );
  return { refusal: isUnpaired ? REFUSALS.dollar : REFUSALS.broken };
}
