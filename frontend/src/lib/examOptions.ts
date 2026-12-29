// LỊCH SỬ THAY ĐỔI
// 2026-12-29: nhận "(A) go (B) goes" cách nhau một dấu cách, bỏ "Mr. A. ... Mr. B."; báo khi có lựa chọn khác bị đánh dấu một phần
// 2026-12-29: nhận nhãn "A、" và nhãn chữ rộng
// 2026-12-28: tạo file

import type { Run, TextStyle } from '@/lib/docxFile';
import { MAX_OPTIONS } from '@/lib/importedExam';
import { commonStyle, halfWidth, plainText, sliceRuns, toMarked } from '@/lib/markedRuns';

export interface FoundOption {
  hasStar: boolean;
  label: Run[];
  content: Run[];
}

export interface FoundOptions {
  /** Where the question itself ends. */
  start: number;
  /** End of the last option, which is one line. */
  end: number;
  options: FoundOption[];
  /** Why these options cannot be used. */
  error: string | null;
}

interface Label {
  letter: number;
  from: number;
  to: number;
  hasStar: boolean;
  /** At the start of a line or cell, or set apart by a tab or several spaces. */
  isStrong: boolean;
}

// "A、" is a label in Chinese and Japanese, but "A、B" is a list of letters.
const LABEL = /(^|\s)(\*\s?)?(?:(\()([A-H])\)|([A-H])\s?(?:[.)]|、(?!\s?[A-H](?:、|\p{Script=Han}))))/gu;

function findLabels(raw: string): Label[] {
  const text = halfWidth(raw);
  /** Where a line starts with "(A)": there "(B)" is a label too, not a place in a sentence. */
  let lineOfA: number | null = null;
  return [...text.matchAll(LABEL)].flatMap((match) => {
    const from = match.index + match[1].length;
    const to = match.index + match[0].length;
    let before = from;
    while (before > 0 && /\s/.test(text[before - 1])) before--;
    const isStrong = before === 0 || /[\n\t\u3000]|\s{2}/.test(text.slice(before, from));
    // Inside a sentence "(A)" often marks a place in it, and "A.M." is no label at all. No abbreviation has a wide sign.
    const hasWideSign = /[^\0-\x7F]/.test(raw[to - 1]);
    const line = text.lastIndexOf('\n', from - 1);
    if (match[4] === 'A' && before <= line + 1) lineOfA = line;
    const isPlace = match[3] && lineOfA !== line;
    if (!isStrong && (isPlace || (!match[3] && /\S/.test(text[to] ?? '') && !hasWideSign))) return [];
    return [{ letter: (match[4] ?? match[5]).charCodeAt(0) - 65, from, to, hasStar: Boolean(match[2]), isStrong }];
  });
}

/**
 * The options A, B, C... in the text of a question. They only count in the right order from A, so "vitamin A." in a
 * sentence is not one. Null when there are none. `cells`: where the text of another cell of the same row starts.
 */
export function findOptions(runs: Run[], cells: ReadonlySet<number> = new Set()): FoundOptions | null {
  const text = plainText(runs);
  const labels = findLabels(text);
  const strong = labels.filter((label) => label.isStrong);
  const firstB = strong.find((label) => label.letter === 1) ?? labels.find((label) => label.letter === 1);
  const first =
    strong.find((label) => label.letter === 0) ??
    labels.filter((label) => label.letter === 0 && firstB && label.from < firstB.from).pop();

  const failed = (error: string): FoundOptions => ({ start: 0, end: text.length, options: [], error });
  if (!first) return strong.length >= 2 ? failed('Không thấy lựa chọn A.') : null;

  const chosen = [first];
  for (;;) {
    const last = chosen[chosen.length - 1];
    const after = labels.filter((label) => label.from >= last.to);
    const next = after.find((label) => label.letter === last.letter + 1);
    if (!next) break;
    // "A. vitamin B. ..." on one line and "B. ..." on the next: the second one is meant, unless "C." comes before it.
    const strongNext = after.find((label) => label.isStrong && label.letter === last.letter + 1);
    const beyond = after.find((label) => label.isStrong && label.letter === last.letter + 2);
    chosen.push(strongNext && (!beyond || strongNext.from < beyond.from) ? strongNext : next);
  }
  if (chosen.length === 1) return first.isStrong ? failed('Chỉ đọc được một lựa chọn.') : null;

  // "Mr. A. Smith or Mr. B. Jones?"
  if (chosen.length === 2 && !chosen.some((label) => label.isStrong)) return null;

  const last = chosen[chosen.length - 1];
  // Another A after the last one starts the options of something else.
  const until = strong.find((label) => label.letter === 0 && label.from > last.from)?.from ?? Infinity;
  if (strong.some((label) => label.from > first.from && label.from < until && !chosen.includes(label) && label.letter !== 0)) {
    return failed('Các lựa chọn không đi đúng thứ tự A, B, C...');
  }
  // One option per line, and then a letter inside a line: "B. vitamin C. now" may be all of B.
  const inside = chosen.findIndex((label) => !label.isStrong);
  if (inside >= 2 && chosen.slice(1, inside).every((label, i) => text.slice(chosen[i].from, label.from).includes('\n'))) {
    const letter = (index: number) => String.fromCharCode(65 + index);
    return failed(`Không rõ "${letter(inside)}." là một lựa chọn hay là chữ trong lựa chọn ${letter(inside - 1)}.`);
  }
  if (chosen.length > MAX_OPTIONS) return failed(`Có ${chosen.length} lựa chọn, tối đa ${MAX_OPTIONS}.`);

  // The last option ends with its line, but a letter alone in its cell has its text in the next one.
  const lineEnd = (from: number) => (text.indexOf('\n', from) < 0 ? text.length : text.indexOf('\n', from));
  let end = lineEnd(last.to);
  if (!text.slice(last.to, end).trim() && cells.has(end + 1)) end = lineEnd(end + 1);
  return {
    start: first.from,
    end,
    options: chosen.map((label, index) => ({
      hasStar: label.hasStar,
      label: sliceRuns(runs, label.from, label.to),
      content: sliceRuns(runs, label.to, chosen[index + 1]?.from ?? end),
    })),
    error: null,
  };
}

/** Which option stands out: none, one, or more than can be right. */
function oddOne(values: string[]): number | 'none' | 'many' {
  if (new Set(values).size === 1) return 'none';
  const marked = values.flatMap((value, index) => (value ? [index] : []));
  const others = (index: number) => new Set(values.filter((_, other) => other !== index));
  // With three or more options, one may also stand out among others of another colour.
  const odd = values.length > 2 ? marked.filter((index) => others(index).size === 1 && !others(index).has(values[index])) : marked;
  return odd.length === 1 ? odd[0] : 'many';
}

export interface MarkedOption {
  index: number;
  name: string;
  /** Bold is also used without any meaning. */
  isBold: boolean;
}

export interface OptionMarks {
  picks: MarkedOption[];
  /** More than one option is marked. */
  hasMany: boolean;
  /** Something that could be a mark, or just part of the text. */
  isUnclear: boolean;
  /** One option is marked, but a part of another one too. */
  isPartial: boolean;
}

const UNDERLINED_LETTER = 'gạch chân chữ cái';
const asValue = (style: TextStyle[keyof TextStyle] | null | undefined) => (style === true ? 'yes' : style || '');

/** Letters are only compared with letters and texts with texts: many exams print all letters in blue or bold. */
export function readMarks(options: FoundOption[]): OptionMarks {
  const labels = (kind: keyof TextStyle) => options.map(({ label }) => asValue(commonStyle(label, kind)));
  const contents = (kind: keyof TextStyle) => options.map(({ content }) => asValue(commonStyle(content, kind)));
  const checks: { name: string; values: string[]; isBold?: boolean }[] = [
    { name: 'dấu *', values: options.map(({ hasStar }) => (hasStar ? 'yes' : '')) },
    { name: 'màu chữ', values: labels('color') },
    { name: 'màu chữ', values: contents('color') },
    { name: 'tô nền', values: labels('highlight') },
    { name: 'tô nền', values: contents('highlight') },
    { name: UNDERLINED_LETTER, values: labels('underline') },
    { name: 'chữ đậm', values: labels('bold'), isBold: true },
    { name: 'chữ đậm', values: contents('bold'), isBold: true },
  ];
  const picks: MarkedOption[] = [];
  let hasMany = false;
  for (const { name, values, isBold = false } of checks) {
    const odd = oddOne(values);
    if (odd === 'many') hasMany = true;
    else if (odd !== 'none') picks.push({ index: odd, name, isBold });
  }

  const isPartlyColored = options.some(({ content }) =>
    (['color', 'highlight'] as const).some((kind) => commonStyle(content, kind) === null)
  );
  // One text underlined from end to end, while the others have no underline at all: neither clearly a mark nor content.
  const underlined = options.filter(({ content }) => content.some((run) => run.underline && run.text.trim()));
  const isOneUnderlined =
    underlined.length === 1 &&
    commonStyle(underlined[0].content, 'underline') === true &&
    commonStyle(underlined[0].label, 'underline') !== true;
  // When every option has such a part it belongs to the question: "s[u]ea[/u]t".
  const hasPartly = (isPartly: (option: FoundOption) => boolean) => {
    const count = options.filter(isPartly).length;
    return count > 0 && count < options.length;
  };
  const isPartial =
    picks.length > 0 &&
    ((['color', 'highlight'] as const).some((kind) => hasPartly(({ content }) => commonStyle(content, kind) === null)) ||
      (picks.some(({ isBold }) => isBold) && hasPartly(({ content }) => commonStyle(content, 'bold') === null)) ||
      (picks.some(({ name }) => name === UNDERLINED_LETTER) &&
        hasPartly(({ label, content }) => {
          const style = commonStyle(content, 'underline');
          return style === null || (style === true && commonStyle(label, 'underline') !== true);
        })));
  return { picks, hasMany, isUnclear: isPartlyColored || isOneUnderlined, isPartial };
}

/** The text of an option without the format that only marks it. */
export const optionText = ({ label, content }: FoundOption) =>
  toMarked(content, {
    bold: commonStyle(content, 'bold') !== true,
    underline: !(commonStyle(content, 'underline') === true && commonStyle(label, 'underline') === true),
  });
