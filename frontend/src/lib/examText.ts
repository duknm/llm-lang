// LỊCH SỬ THAY ĐỔI
// 2026-12-29: phần sau có câu hỏi mới thì chưa hết đề hoặc là mã đề khác; bảng đáp án chỉ đọc theo một hướng; không chắc thì bỏ trống và báo
// 2026-12-29: bài đọc giữ câu dẫn để hiện trong khung xem trước
// 2026-12-29: đề đánh số trần nhận được "ĐÁP ÁN: 1.A 2.B"; "Đáp án: 2.B" dưới câu 2 là B; đáp án một phần không thành đáp án gõ
// 2026-12-29: đọc đáp án cùng dòng với tiêu đề hoặc tên phần, gộp bảng không hiểu được, nhận nhãn kiểu Trung Quốc
// 2026-12-28: tạo file

import type { Paragraph, ParagraphNote, Run } from '@/lib/docxFile';
import { findOptions, optionText, readMarks } from '@/lib/examOptions';
import type { FoundOptions, OptionMarks } from '@/lib/examOptions';
import { finishExam, literalMarks, LITERAL_MARKS, plainKey, splitAnswers } from '@/lib/importedExam';
import type { ImportedExam, ImportedPassage } from '@/lib/importedExam';
import { commonStyle, halfWidth, plainText, sliceRuns, toMarked } from '@/lib/markedRuns';

interface Line {
  runs: Run[];
  /** Only to find labels and titles in: wide letters are narrow here. What the author gets comes from `runs`. */
  text: string;
  /** Lines of the same paragraph share it. */
  paragraph: number;
  cell: Paragraph['cell'];
  notes: ParagraphNote[];
}

const NOTES: Record<ParagraphNote, string> = {
  image: 'Có ảnh hoặc hình vẽ, web không đọc được.',
  formula: 'Có công thức, web không đọc được.',
  symbol: 'Có ký hiệu đặc biệt, web không đọc được.',
  hidden: 'Có chữ bị ẩn trong Word, web không lấy chữ đó.',
  script: 'Có chỉ số trên hoặc dưới, web đưa thành chữ thường (m² thành m2).',
  ruby: 'Có phiên âm đặt trên chữ, web chỉ lấy chữ.',
  numbering: 'Có kiểu đánh số tự động mà web không hiểu.',
  embedded: 'Có tài liệu khác được nhúng vào, web không đọc được.',
  footnote: 'Có chú thích cuối trang hoặc cuối bài, web không đọc phần chú thích.',
};

// ---------------------------------------------------------------- Lines

function toLines(paragraphs: Paragraph[]): Line[] {
  return paragraphs.flatMap(({ label, runs, cell, notes }, paragraph) => {
    const all = label ? [{ ...label, text: `${label.text}\t` }, ...runs] : runs;
    const text = plainText(all);
    let from = 0;
    return text.split('\n').flatMap((lineText, index) => {
      const lineRuns = sliceRuns(all, from, from + lineText.length);
      from += lineText.length + 1;
      const lineNotes = index === 0 ? notes : [];
      return lineText.trim() || lineNotes.length > 0 ? [{ runs: lineRuns, text: halfWidth(lineText), paragraph, cell, notes: lineNotes }] : [];
    });
  });
}

const cut = (line: Line, from: number, to?: number): Line => ({
  ...line,
  runs: sliceRuns(line.runs, from, to),
  text: line.text.slice(from, to),
});
/** The text as it is in the file. */
const written = (line: Line, from = 0) => plainText(line.runs).slice(from);

/** One text out of several lines; a new paragraph is `gap`. */
function join(lines: Line[], gap = '\n'): Run[] {
  return lines.flatMap((line, index) => {
    if (index === 0) return line.runs;
    const separator = line.paragraph === lines[index - 1].paragraph || line.cell ? '\n' : gap;
    return [{ text: separator, bold: false, underline: false, color: '', highlight: '' }, ...line.runs];
  });
}

/** Bold from start to end only says that this is a heading or a question. */
const textOf = (lines: Line[], gap?: string) => {
  const runs = join(lines, gap);
  return toMarked(runs, { bold: commonStyle(runs, 'bold') !== true });
};
/** The options in these lines. A letter alone in its cell has its text in the next one. */
function optionsOf(lines: Line[]): FoundOptions | null {
  const cells = new Set<number>();
  let position = 0;
  lines.forEach(({ text, cell }, i) => {
    const before = lines[i - 1]?.cell;
    if (cell && before && before.table === cell.table && before.row === cell.row && before.column !== cell.column) cells.add(position);
    position += text.length + 1;
  });
  return findOptions(join(lines), cells);
}
const rawOf = (lines: Line[]) => plainText(join(lines)).replace(/\t/g, ' ').trim();

// ---------------------------------------------------------------- What a line is

const QUESTION = /^\s*(câu hỏi|câu|question|bài)\s*(\d{1,3})\s*(?:[.:)、]+|[-–](?!\s*\d)|(?=[([])|$)\s*/iu;
const BARE_QUESTION = /^\s*(\d{1,3})\s*(?:[.)](?!\d)|、(?!\s*\d))\s*/;
const HEADING =
  /^\s*((?:phần|part|section)\s+([IVX]+|\d{1,2}|[A-H])(?![\p{L}\p{N}])|phần\s+(trắc nghiệm|tự luận|đọc hiểu|nghe|viết)(?!\p{L}))\s*[.:)\-–]*\s*/iu;
const MAJOR_NUMBER = /^\s*(?:phần|part|section)\s+(?:[IVX]+|\d{1,2}|[A-H])\s*[.:)\-–]\s*/iu;
const ROMAN_HEADING = /^\s*(([IVX]{1,5})\s*[.:)\-–])\s*/;
const LETTER_HEADING = /^\s*([A-H])\s*[.:)]\s+(?=\S)(?=\P{Ll}*$)(?=(?:.*\p{Lu}){4})/u;

const ENGLISH_ORDER =
  /^\W*(?:mark|choose|circle|read|give|complete|fill|rewrite|find|put|write|listen|look|underline|select|pick|match|arrange|rearrange|reorder|make|use|combine|supply|identify|decide|answer|indicate|finish|correct|change|turn|tick)\s+(?:the|a|an|one|each|your|these|this|those|all|in|with|out|at|to|and|or|from|whether|only|sentences?|words?|questions?|correct|following|appropriate|suitable|best|full|new|complete|meaningful)\b/i;
const VIETNAMESE_ORDER =
  /^[^\p{L}]*(?:(?:em )?hãy|chọn|đọc|điền|viết|hoàn thành|tìm|khoanh|sắp xếp|cho dạng|nghe|nối|xác định|trả lời|dựa vào|chia|đặt câu|đánh dấu|gạch chân|chuyển|kết hợp|dịch)(?=[\s:])/iu;
const CHOSEN =
  /^[^\p{L}]*(?:vậy\s+)?(?:ta\s+)?chọn\s+(?:(?:đáp án|phương án|câu|ý)\s+)?(?:đúng\s+)?(?:là\s*)?:?\s*([A-H])(?![\p{L}\p{N}])/iu;
const PASSAGE_ORDER = [
  /^\W*(?:read|look at)\b.*\b(?:passage|text|paragraph|letter|e-?mail|advertisement|announcement|leaflet|notice|conversation|dialogue|article|story)\b/i,
  /\b(?:following|below)\s+(?:\w+\s+)?(?:passage|text|paragraph|letter|e-?mail|advertisement|announcement|leaflet|article|story)\b/i,
  /^[^\p{L}]*(?:em )?(?:hãy )?(?:đọc|dựa vào).*(?:đoạn|bài|văn bản|thông tin|câu chuyện|mẩu|thư)/iu,
  /(?:đoạn văn|bài đọc|đoạn trích|văn bản)\s+(?:sau|dưới đây)/iu,
];
const RANGE =
  /(?:questions?|câu(?: hỏi)?|blanks?|from|từ)\D{0,20}?(\d{1,3})\s*(?:to|-|–|—|đến(?: câu)?|and|và)\s*(\d{1,3})/iu;

const isOrder = ({ text }: Line) => (ENGLISH_ORDER.test(text) || VIETNAMESE_ORDER.test(text)) && !CHOSEN.test(text);
const isPassageOrder = (text: string) => PASSAGE_ORDER.some((order) => order.test(text));

// Any sign may stand in front, such as "=>" or "-", but not a blank to fill in.
const ANSWER =
  /^[^\p{L}\p{N}_.…]*(?:(?:đáp án|answer|correct answer|(?:参考|正确)?答案)(?:\s+đúng)?(?:\s+là)?\s*[:.]|(?:đáp án|answer|答案)(?:\s+đúng)?(?:\s+là)?(?=\s+[A-H]\s*[.)]?\s*$))\s*/iu;
const EXPLANATION = /^[^\p{L}\p{N}_.…]*(?:giải thích|lời giải|hướng dẫn giải|explanation)(?:\s+chi tiết)?\s*(?:[:.]\s*|$)/iu;

const END = /^[^\p{L}\p{N}]*(?:hết|the end)[^\p{L}\p{N}]*$/iu;
const KEY_TITLE =
  /^[^\p{L}]*(?:(?:phần|bảng|gợi ý)\s+đáp án|answer keys?|đáp án\s+(?:[-–]\s*)?(?:và|chi tiết|tham khảo|gợi ý|thang điểm|biểu điểm|đề|mã|môn)|hướng dẫn chấm)(?!\p{L})/iu;
const MAX_TITLE = 80;
/** Stands above an exam when a file holds several of them. */
const EXAM_CODE = /^[^\p{L}\p{N}]*(?:mã đề(?: thi)?|đề(?: thi)?(?: số)?)\s*[:.]?\s*\d{1,4}(?![\p{L}\p{N}])/iu;
const isExamCode = (text: string) => text.length <= MAX_TITLE && EXAM_CODE.test(text) && countPairs(text) === 0;
/** Also stands above the answer of a single question. */
const SHORT_TITLE = /^[^\p{L}]*(?:(đáp án|answers?|keys?|(?:参考)?答案)|(?:phần\s+)?(?:lời giải|hướng dẫn giải|giải thích)(?:\s+chi tiết)?)[^\p{L}]*$/iu;

/** The words that may have a whole key behind them. */
const KEY_WORDS = /^[^\p{L}\p{N}]*(?:(?:phần|bảng|gợi ý)\s+đáp án|answer keys?|đáp án|answers?|keys?|hướng dẫn chấm|(?:参考)?答案)(?!\p{L})[\s:.)\-–]*/iu;

interface Title {
  mode: Mode;
  /** Where the title ends and answers in the same line start. */
  to: number;
  /** Also stands above or before the answer of a single question. */
  isWeak: boolean;
}
/**
 * How the part after the questions gives typed answers: as such, only in a line "Đáp án:", or either way. Without a
 * title of a key ("HẾT" is none) any text may stand there: 'letters' takes no other answers.
 */
type Mode = 'key' | 'solutions' | 'both' | 'letters';

function readTitle(text: string): Title | null {
  // "III. ĐÁP ÁN"
  const numbered = MAJOR_NUMBER.exec(text) ?? ROMAN_HEADING.exec(text);
  const own = numbered && readKeyTitle(text.slice(numbered[0].length));
  if (numbered && own && numbered[0].length + own.to === text.length) return { ...own, to: text.length, isWeak: false };
  return readKeyTitle(text);
}

function readKeyTitle(text: string): Title | null {
  if (END.test(text)) return { mode: 'letters', to: text.length, isWeak: false };
  const key = findInlineKey(text);
  const title = KEY_TITLE.exec(text);
  if (title && (key !== null || text.length - title[0].length <= MAX_TITLE)) {
    const colon = /:\s*(?=\S)/g;
    colon.lastIndex = title[0].length;
    const to = key ?? (colon.test(text) ? colon.lastIndex : text.length);
    return { mode: /lời giải|giải thích|chi tiết|hướng dẫn/i.test(text) ? 'both' : 'key', to, isWeak: false };
  }
  if (key !== null) return { mode: 'key', to: key, isWeak: true };
  const short = SHORT_TITLE.exec(text);
  return short && { mode: short[1] ? 'key' : 'solutions', to: text.length, isWeak: true };
}

const PAIR = /(?:(?:câu|question)\s*)?(\d{1,3})\s*(?:[.:)、\-–]\s*)?([A-H])(?![\p{L}\p{N}])[.,;|]?/giu;
/** Pairs in a line with other text: "2 a day" is none. */
const CLEAR_PAIR = /(?<!\d)\d{1,3}(?:\s*[.:)、\-–]\s*[A-Ha-h]|\s*[A-H])(?![\p{L}\p{N}])/gu;
const countPairs = (text: string) => text.match(CLEAR_PAIR)?.length ?? 0;
const MANY_PAIRS = 3;

/** "1.A 2.B 3-C": the pairs of a line that holds nothing else. */
function readPairs(text: string): { number: number; letter: string }[] {
  if (text.replace(PAIR, '').trim()) return [];
  return [...text.matchAll(PAIR)].flatMap(([, number, letter]) =>
    // Only the word before the number may be in any case.
    letter === letter.toUpperCase() ? [{ number: Number(number), letter }] : []
  );
}

const afterHeading = (text: string) => text.slice(readHeading(text)?.to ?? 0);

/** Where the answers start in "Đáp án: 1.A 2.B" or "Đáp án phần I: 1.A 2.B". Null when the line has no such key. */
function findInlineKey(text: string): number | null {
  const words = KEY_WORDS.exec(text);
  if (!words) return null;
  const colon = text.indexOf(':', words[0].length);
  // "Đáp án câu 4: 1-C, 2-A" is about question 4 alone.
  const isOfOne = /(?:câu|question|bài)\s*\d/i.test(text.slice(words[0].length, colon));
  const starts = [words[0].length, ...(colon < 0 || isOfOne ? [] : [colon + 1])];
  const start =
    starts.find((from) => readPairs(afterHeading(text.slice(from))).length >= 2) ??
    // With other text in between it is a key too, but one that is only shown.
    starts.find((from) => countPairs(text.slice(from)) >= MANY_PAIRS);
  return start ?? null;
}

/** Numbers inside a question: things to match or to put in order. */
const ITEM = /(?:^|\s)(\d{1,2})\s*[.)\-–](?!\d)/g;

const questionNumber = (text: string) => Number(QUESTION.exec(text)?.[2] ?? BARE_QUESTION.exec(text)?.[1] ?? NaN);

function startsOptions(text: string): boolean {
  if (/^\s*\(?A\s?[.)、]/.test(text)) return true;
  const a = /\sA\s?[.)、]/.exec(text);
  return a !== null && /\sB\s?[.)、]/.test(text.slice(a.index + a[0].length));
}

/** Only the letters and digits, to compare two prints of a question. */
const lettersOf = (text: string) => plainKey(text).replace(/[^\p{L}\p{N}]/gu, '');

/** A question as it stands in the file, in the exam or printed again below it. */
interface Printed {
  line: number;
  number: number;
  prompt: string;
  hasOptions: boolean;
  /** Nothing above it is the same. */
  isNew: boolean;
}

function findPrinted(lines: Line[]): Printed[] {
  const { starts } = findStarts(lines);
  const seen = new Set<string>();
  return starts.map(({ line, number, to }, index) => {
    const block = lines.slice(line, starts[index + 1]?.line);
    const stop = block.findIndex(({ text }, i) => i > 0 && (ANSWER.test(text) || EXPLANATION.test(text) || CHOSEN.test(text)));
    const own = [cut(block[0], to), ...block.slice(1, stop < 0 ? undefined : stop)];
    const found = optionsOf(own);
    const hasOptions = found !== null && found.options.length > 1;
    const prompt = lettersOf(plainText(hasOptions ? sliceRuns(join(own), 0, found.start) : own[0].runs));
    const options = hasOptions ? found.options.map((option) => plainKey(plainText(option.content))) : [];
    const key = JSON.stringify([number, options]);
    // A key may leave the question out and print its options only.
    const isNew = !seen.has(key + prompt) && !(prompt === '' && seen.has(key));
    seen.add(key + prompt).add(key);
    return { line, number, prompt, hasOptions, isNew };
  });
}

/** For each line, the first of `items` at or after it. */
function nextOf<T>(count: number, items: T[], lineOf: (item: T) => number): (T | null)[] {
  const next: (T | null)[] = Array(count + 1).fill(null);
  let last = items.length - 1;
  for (let i = count - 1; i >= 0; i--) {
    next[i] = next[i + 1];
    while (last >= 0 && lineOf(items[last]) === i) next[i] = items[last--];
  }
  return next;
}

/** "D." alone in its cell has its text in the next one: "Hết" may be an option. */
const isOptionCell = (lines: Line[], i: number) => {
  const [before, own] = [lines[i - 1], lines[i]];
  return Boolean(
    own.cell && before?.cell?.table === own.cell.table && before.cell.row === own.cell.row && /^\s*\(?[A-H]\s?[.)、]\s*$/.test(before.text)
  );
};

/** Where the questions end, and whether another exam starts there instead of the answers. */
function findEnd(lines: Line[]): { end: number; isOther: boolean } {
  const count = lines.length;
  const texts = lines.map(({ text }) => text);
  const titles = texts.map((text, i) => (isOptionCell(lines, i) ? null : readTitle(text)));
  let last = NaN;
  /** For each line, the number that the next numbered line starts with. */
  const next: (number | null)[] = [];
  for (let i = count - 1, number: number | null = null; i >= 0; i--) {
    next[i] = number;
    const text = afterHeading(texts[i]);
    const own = /^\s*\d+\s*$/.test(text) ? Number(text) : questionNumber(text);
    if (!Number.isNaN(own)) number = own;
    else if (countPairs(text) >= MANY_PAIRS) number = parseInt(text.match(CLEAR_PAIR)![0]);
  }

  const printed = findPrinted(lines);
  const lineOf = (question: Printed) => question.line;
  const lineNumbers = texts.map((_, i) => i);
  const nextPrinted = nextOf(count, printed, lineOf);
  const nextNew = nextOf(count, printed.filter(({ hasOptions, isNew }) => hasOptions && isNew), lineOf);
  const nextCode = nextOf(count, lineNumbers.filter((i) => isExamCode(texts[i])), Number);
  const nextKey = nextOf(count, lineNumbers.filter((i) => titles[i] && titles[i].mode !== 'letters'), Number);
  /** Names of parts that stand nowhere above. */
  const parts = new Set<string>();
  const nextPart = nextOf(
    count,
    lineNumbers.filter((i) => {
      const heading = titles[i] ? null : headingAt(lines, i);
      if (!heading) return false;
      const name = `${heading.isMajor} ${heading.part}`;
      const isFirst = !parts.has(name);
      parts.add(name);
      return isFirst;
    }),
    Number
  );
  const firstMajor = lineNumbers.find((i) => readHeading(texts[i])?.isMajor) ?? count;
  /** How many questions with options stand in or after a line, and how many of them are new. */
  const totals: { all: number; fresh: number }[] = Array(count + 1).fill({ all: 0, fresh: 0 });
  for (let i = count - 1; i >= 0; i--) {
    const own = nextPrinted[i]?.line === i ? nextPrinted[i]! : null;
    const { all, fresh } = totals[i + 1];
    totals[i] = { all: all + Number(own?.hasOptions ?? false), fresh: fresh + Number((own?.hasOptions && own.isNew) ?? false) };
  }

  /** The last question, and how many items 1, 2... it has to match: "Đáp án: 1-C, 2-A" is then its own answer. */
  let question = { line: 0, number: NaN, items: 0 };
  /**
   * What stands below a line that looks like the end. New questions are no answers: either the exam goes on, or it is
   * another one, whose key must not be used for this one.
   */
  const lookAfter = (i: number, title: Title | null): 'answers' | 'exam' | 'other' => {
    const fresh = nextNew[i];
    const code = nextCode[i];
    const key = nextKey[i] ?? count;
    if (fresh && (code === null || code > fresh.line)) {
      if (!(fresh.number <= question.number)) return 'exam';
      const part = nextPart[i];
      if (part !== null && part <= fresh.line) return 'exam';
    }
    if (code !== null && code <= key) {
      const first = nextPrinted[code];
      // "MÃ ĐỀ 101" may also stand above the key.
      if (first && (fresh || (first.line < (nextKey[code] ?? count) && first.isNew && !readsAsAnswer(texts[first.line])))) return 'other';
    }
    if (totals[i].fresh * 2 > totals[i].all) return 'other';
    if (!title || title.mode === 'letters') {
      const following = nextPrinted[i];
      if (following && following.line < key && following.number === question.number + 1) return 'exam';
    }
    // "Lời giải" below the last question of a part, and then a part without options.
    const part = nextPart[i + 1];
    const isPart = part !== null && readHeading(texts[part])!.isMajor && nextPrinted[part] !== null;
    return title?.isWeak && title.to === texts[i].length && isPart && firstMajor < i ? 'exam' : 'answers';
  };

  /** "1." starts no question then, see `findStarts`. */
  let hasWords = false;
  const isOwnAnswer = (pairs: { number: number }[]) =>
    question.items > 1 && !(question.number > question.items && pairs.some(({ number }) => number === question.number));
  /** Whether options stand below this line, before the next number. */
  const hasOptions = (i: number) => {
    let end = i + 1;
    while (end < count && Number.isNaN(questionNumber(texts[end]))) end++;
    return texts.slice(i, end).some(startsOptions);
  };
  const pairsAt = texts.map((text, i) => (isOptionCell(lines, i) ? [] : readPairs(text.slice(headingAt(lines, i)?.to ?? 0))));
  /** The highest number in the lines of pairs that start here. */
  const highest: number[] = Array(count + 1).fill(0);
  for (let i = count - 1; i >= 0; i--) {
    if (pairsAt[i].length > 0) highest[i] = Math.max(highest[i + 1], ...pairsAt[i].map(({ number }) => number));
  }

  for (let i = 0; i < count; i++) {
    const text = texts[i];
    if (!Number.isNaN(last)) {
      const title = titles[i];
      let isEnd = false;
      if (isExamCode(text)) isEnd = lookAfter(i, null) === 'other';
      else if (title && !title.isWeak) isEnd = true;
      // Without a title these are only a key when they go up to the last question; else they may belong to it.
      else if (pairsAt[i].length >= MANY_PAIRS && (title || !(highest[i] < question.number))) isEnd = true;
      else if (title) {
        // Above a single answer the next question goes on counting; before a key or solutions it starts again.
        const isInline = title.to < text.length;
        const following = next[i];
        isEnd =
          (following === null ? isInline : following <= last) &&
          !(isInline && isOwnAnswer(readPairs(text.slice(title.to))));
      }
      const after = isEnd ? lookAfter(i, title) : 'exam';
      if (after !== 'exam') {
        // The title may be a cell of the key table, such as "Đáp án".
        let end = i;
        while (lines[i].cell && lines[end - 1]?.cell?.table === lines[i].cell!.table && end - 1 > question.line) end--;
        return { end, isOther: after === 'other' };
      }
    }
    const number = questionNumber(text);
    const word = QUESTION.exec(text);
    if (word && !/^bài/i.test(word[1])) hasWords = true;
    if (!hasWords && headingAt(lines, i)) question = { line: i, number: NaN, items: 0 };
    // Where the numbers started again inside a question, those that go on counting are its items, unless they have options.
    const isItem = number <= question.number || (question.items > 1 && number === question.items + 1 && !hasOptions(i));
    const label = word ?? (!hasWords && !isItem ? BARE_QUESTION.exec(text) : null);
    if (label) question = { line: i, number, items: 0 };
    if (!Number.isNaN(number)) last = number;
    for (const [, item] of text.slice(label?.[0].length ?? 0).matchAll(ITEM)) {
      if (Number(item) === question.items + 1) question.items++;
    }
  }
  return { end: count, isOther: false };
}

/** "Câu 1: B", "1. B. goes" */
const readsAsAnswer = (text: string) => {
  const label = QUESTION.exec(text) ?? BARE_QUESTION.exec(text);
  return readPairs(text).length > 0 || /^[A-H](?:\s*[.)]|\s*$)/.test(text.slice(label?.[0].length ?? 0));
};

interface Heading {
  title: string;
  /** To compare the parts of the exam with those of the key: "II" and "2" are the same. */
  part: string;
  isMajor: boolean;
  /** Where the text after it starts. */
  to: number;
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10 };
const romanValue = (roman: string) =>
  [...roman].reduce((sum, digit, i) => sum + (ROMAN[roman[i + 1]] > ROMAN[digit] ? -1 : 1) * ROMAN[digit], 0);

function readHeading(text: string): Heading | null {
  const major = HEADING.exec(text);
  if (major) {
    const id = (major[2] ?? major[3]).toUpperCase();
    const part = /^[IVX]+$/.test(id) ? String(romanValue(id)) : id;
    return { title: major[1].toUpperCase(), part, isMajor: true, to: major[0].length };
  }
  const roman = ROMAN_HEADING.exec(text);
  if (roman) return { title: roman[2], part: String(romanValue(roman[2])), isMajor: false, to: roman[0].length };
  const letter = LETTER_HEADING.exec(text);
  return letter && { title: letter[1], part: letter[1], isMajor: false, to: letter[0].length };
}

/** "B. VOCABULARY" is a heading unless A or C stands next to it: it is an option then. */
function headingAt(lines: Line[], index: number): Heading | null {
  const heading = readHeading(lines[index].text);
  if (!heading || heading.isMajor || !LETTER_HEADING.test(lines[index].text)) return heading;
  const hasLetter = (near: Line[], offset: number) => {
    const letter = String.fromCharCode(heading.title.charCodeAt(0) + offset);
    return near.some(({ text }) => new RegExp(`(^|\\s)${letter}\\s?[.)]`).test(text));
  };
  return hasLetter(lines.slice(Math.max(index - 4, 0), index), -1) || hasLetter(lines.slice(index + 1, index + 4), 1)
    ? null
    : heading;
}

// ---------------------------------------------------------------- Where questions start

interface Start {
  line: number;
  number: number;
  /** Length of the label. */
  to: number;
  /** The count began again without a reason: this may be a list inside a question, or the question above it. */
  isUnsure?: boolean;
}

/**
 * The lines that start a question. Bare numbers ("1.") only count where no question is written "Câu 1", and only in
 * order: they also number other things. "Bài 1" above such numbers is an instruction.
 */
function findStarts(lines: Line[]): { starts: Start[]; orders: Set<number> } {
  const words = lines.map(({ text }) => QUESTION.exec(text));
  const bares = lines.map(({ text }, i) => (words[i] ? null : BARE_QUESTION.exec(text)));
  const isExercise = (i: number) => /^bài$/i.test(words[i]?.[1] ?? '');
  const isWord = (i: number) => words[i] !== null && !isExercise(i);
  const orders = new Set<number>();
  lines.forEach((_, i) => {
    if (!isExercise(i)) return;
    let next = i + 1;
    while (next < lines.length && !words[next] && !bares[next] && !headingAt(lines, next)) next++;
    if (next < lines.length && (isWord(next) || bares[next])) orders.add(i);
  });

  // Up to the next heading or instruction, all questions are numbered in the same way.
  const usesWords: boolean[] = [];
  for (let i = 0; i < lines.length; ) {
    let end = i + 1;
    while (end < lines.length && !headingAt(lines, end) && !isOrder(lines[end]) && !orders.has(end)) end++;
    const hasWords = lines.slice(i, end).some((_, offset) => words[i + offset] && !orders.has(i + offset));
    while (i < end) usesWords[i++] = hasWords;
  }

  let starts: Start[] = [];
  /** Where the count last began again, and the number before. */
  let restart: { length: number; last: number; isList: boolean } | null = null;
  const hasOptionsIn = (from: number, to: number | undefined) => (optionsOf(lines.slice(from, to))?.options.length ?? 0) > 1;
  /** Whether a list of items without options stands in the question before it: its last item may have those of the question. */
  const isListOf = (length: number) =>
    starts.slice(length, -1).every(({ line }, index) => !hasOptionsIn(line, starts[length + index + 1].line));
  lines.forEach((_, i) => {
    const word = words[i];
    if (word) {
      if (!orders.has(i)) {
        starts.push({ line: i, number: Number(word[2]), to: word[0].length });
        restart = null;
      }
      return;
    }
    const bare = bares[i];
    if (!bare || usesWords[i]) return;
    const number = Number(bare[1]);
    const last = starts[starts.length - 1]?.number;
    const hasOptions = () => {
      let next = i + 1;
      while (next < lines.length && !bares[next]) next++;
      return hasOptionsIn(i, next);
    };
    if (restart && number === restart.last + 1 && number !== 1 && (number !== last + 1 || (restart.isList && isListOf(restart.length)))) {
      // The numbers in between were a list inside a question.
      starts = starts.slice(0, restart.length);
      restart = null;
    } else if (last !== undefined && number !== last + 1) {
      if (number === 1) {
        const from = starts[starts.length - 1].line;
        const isApart = lines.slice(from + 1, i).some((line, j) => headingAt(lines, from + 1 + j) || isOrder(line) || readTitle(line.text));
        restart = { length: starts.length, last, isList: !isApart && !hasOptionsIn(from, i) && !hasOptions() };
      } else if (!(number > last && number <= last + 3 && hasOptions())) return;
    } else if (last === undefined && number !== 1 && !bares.some((other) => Number(other?.[1]) === number + 1)) return;
    starts.push({ line: i, number, to: bare[0].length, isUnsure: restart?.isList });
  });
  const { length, isList } = restart ?? { length: 0, isList: false };
  if (isList && starts.length > length + 1 && isListOf(length) && hasOptionsIn(starts[starts.length - 1].line, undefined)) {
    starts = starts.slice(0, length);
  }
  starts.forEach((start, index) => {
    if (start.number === 1 && start.isUnsure) starts[index - 1].isUnsure = true;
  });
  return { starts, orders };
}

// ---------------------------------------------------------------- Questions

interface Source {
  name: string;
  /** Position of the option, -1 when there is no such option. */
  index?: number;
  typed?: string[];
}

interface Draft {
  number: number;
  part: Heading | null;
  options: string[];
  /** Without the instruction of its group. */
  prompt: string;
  lead: string;
  passage: number | null;
  marks: OptionMarks | null;
  sources: Source[];
  explanations: string[];
  issues: string[];
  raw: string;
  error: string | null;
}

/** The instruction above a group of questions. */
interface Group {
  text: string;
  range: [number, number] | null;
  isPassage: boolean;
  passageLines: Line[];
  questions: Draft[];
}

const letterIndex = (letter: string, options: string[]) => {
  const index = letter.toUpperCase().charCodeAt(0) - 65;
  return index < options.length ? index : -1;
};

/** Reads "B", "B. goes" or "goes"; what follows the letter may explain it. */
function readChoice(text: string, options: string[]): { indexes: number[]; rest: string } | null {
  const same = options.flatMap((option, index) => (plainKey(option) === plainKey(text) ? [index] : []));
  const letter = /^\s*([A-H])\s*(?:[.:),;、\-–]+\s*|$)/.exec(halfWidth(text));
  if (!letter) return same.length === 1 ? { indexes: same, rest: '' } : null;
  const rest = text.slice(letter[0].length).trim();
  const named = options.findIndex((option) => rest && plainKey(option) === plainKey(rest));
  const indexes = [letterIndex(letter[1], options), ...(named >= 0 ? [named] : []), ...(same.length === 1 ? same : [])];
  return { indexes: [...new Set(indexes)], rest: named >= 0 ? '' : rest };
}

const ANSWER_LINE = 'dòng đáp án';
const hasItems = (text: string, pairs: { number: number }[]) => {
  const items = new Set([...text.matchAll(ITEM)].map(([, item]) => Number(item)));
  return pairs.every(({ number }) => items.has(number));
};

function addAnswer(draft: Draft, name: string, text: string) {
  if (!/[\p{L}\p{N}]/u.test(text)) return;
  const pairs = readPairs(halfWidth(text));
  const isOfThis = pairs.some(({ number }) => number === draft.number);
  if (draft.options.length > 0) {
    // "2.B" below question 2.
    const choice = readChoice(text, draft.options) ?? (isOfThis && pairs.length === 1 ? readChoice(pairs[0].letter, draft.options) : null);
    if (!choice) {
      draft.issues.push(`Không hiểu đáp án "${text.trim()}" trong ${name}.`);
      return;
    }
    draft.sources.push(...choice.indexes.map((index) => ({ name, index })));
    if (choice.rest) draft.explanations.push(choice.rest);
  } else if (/^\s*[A-H]\s*[.)]?\s*$/.test(halfWidth(text))) {
    draft.issues.push(`Đáp án trong ${name} là chữ cái ${text.trim()} nhưng không đọc được lựa chọn nào.`);
  } else if (
    isOfThis &&
    (pairs.some(({ number }) => number < draft.number) || (name === ANSWER_LINE && pairs.length > 1 && !hasItems(draft.prompt, pairs)))
  ) {
    // Below question 1, "1-C, 2-A" can only match items that it has.
    draft.issues.push(`"${text.trim()}" là đáp án của nhiều câu nên không dùng cho câu này.`);
  } else draft.sources.push({ name, typed: splitAnswers(text) });
}

/** Lines that explain a question; "Chọn B" in them is also an answer. */
function addExplanation(draft: Draft, lines: Line[]) {
  for (const { text } of lines) {
    const chosen = CHOSEN.exec(text);
    if (chosen && draft.options.length > 0) {
      draft.sources.push({ name: 'lời giải', index: letterIndex(chosen[1], draft.options) });
    }
  }
  const text = textOf(lines);
  if (text) draft.explanations.push(text);
}

const isPartly = (runs: Run[], kind: 'color' | 'highlight') => commonStyle(runs, kind) === null;

class ExamReader {
  private readonly drafts: Draft[] = [];
  private readonly groups: Group[] = [];
  private readonly unused: ImportedExam['unused'] = [];
  private readonly notes: string[] = [];
  private part: Heading | null = null;
  private group: Group | null = null;
  /** The question that unknown text may belong to. */
  private previous: Draft | null = null;
  /** Unknown text since the last instruction. */
  private hasUnknown = false;
  private restarts = 0;
  /** Of the last heading "I.", "II."... */
  private roman = 0;
  /** Smaller headings only tell parts apart when there are no bigger ones. */
  private readonly hasMajorParts: boolean;

  constructor(private readonly lines: Line[]) {
    this.hasMajorParts = lines.some(({ text }) => readHeading(text)?.isMajor);
  }

  read(): ImportedExam {
    const { end, isOther } = findEnd(this.lines);
    const body = this.lines.slice(0, end);
    const { starts, orders } = findStarts(body);
    this.readBetween(body.slice(0, starts[0]?.line ?? end), orders, 0);
    starts.forEach((start, index) => {
      const next = starts[index + 1]?.line ?? end;
      this.readQuestion(start, body.slice(start.line, next), orders);
      const following = starts[index + 1]?.number;
      if (following === 1) this.restarts++;
      if (following !== undefined && following > start.number + 1) {
        this.drafts[index].issues.push(`Sau câu này số câu nhảy tới ${following}: có thể web đọc sót câu.`);
      }
      if (start.isUnsure) {
        this.drafts[index].issues.push('Ở đây số câu đếm lại từ 1 mà không có tên phần: có thể là danh sách nằm trong một câu.');
      }
    });
    if (isOther) this.reportForeign(findStarts(this.lines.slice(end)).starts.map(({ number }) => number));
    else this.readKey(this.lines.slice(end), body);
    return this.finish();
  }

  private setPart(heading: Heading) {
    if (heading.isMajor || !this.hasMajorParts) this.part = heading;
  }

  private reportForeign(numbers: number[]) {
    this.notes.push(
      `Sau phần đề còn ${numbers.length} câu có nội dung khác với đề (câu ${numbers.join(', ')}), web không đọc. ` +
        'Nếu file có nhiều mã đề, hãy tách mỗi đề thành một file.'
    );
  }

  private leave(line: Line) {
    this.leaveText(written(line).replace(/\t/g, ' ').trim() || line.notes.map((note) => NOTES[note]).join(' '));
  }

  private leaveText(text: string) {
    const last = this.drafts[this.drafts.length - 1];
    this.unused.push({ place: last ? `Sau câu ${last.number}` : 'Đầu file', text });
  }

  /** Text that stands between two questions, or before the first one. `offset`: position of `lines` in the body. */
  private readBetween(lines: Line[], orders: Set<number>, offset: number) {
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      const heading = headingAt(lines, i);
      if (heading) {
        const roman = /^[IVX]+$/.test(heading.title) ? Number(heading.part) : 0;
        const mayBelong = this.previous?.options.length === 0 && /\p{Ll}/u.test(line.text.slice(heading.to));
        if (roman && mayBelong && (roman === 1 || roman !== this.roman + 1)) {
          this.previous!.issues.push(`Dòng có số "${heading.title}" sau câu này được coi là tên phần: hãy xem nó có thuộc câu này không.`);
        }
        this.roman = roman;
        this.setPart(heading);
        this.group = null;
        this.previous = null;
        this.hasUnknown = false;
        line = cut(line, heading.to);
        if (!isOrder(line)) {
          this.leave(lines[i]);
          continue;
        }
      }
      const isCollecting = this.group?.isPassage && this.group.questions.length === 0;
      const exercise = orders.has(offset + i) ? QUESTION.exec(line.text) : null;
      if (exercise || (isOrder(line) && (!isCollecting || isPassageOrder(line.text)))) {
        if (exercise) line = cut(line, exercise[0].length);
        const range = RANGE.exec(line.text);
        this.group = {
          text: textOf([line]),
          range: range && [Number(range[1]), Number(range[2])],
          isPassage: isPassageOrder(line.text),
          passageLines: [],
          questions: [],
        };
        this.groups.push(this.group);
        this.previous = null;
        this.hasUnknown = false;
      } else if (isCollecting) this.group!.passageLines.push(line);
      else {
        this.leave(line);
        if (this.previous) this.previous.issues.push('Ngay sau câu này có đoạn chữ web không biết thuộc về đâu.');
        else if (this.group) this.hasUnknown = true;
      }
    }
  }

  private readQuestion(start: Start, block: Line[], orders: Set<number>) {
    const lines = [cut(block[0], start.to), ...block.slice(1)];
    const isTypedSoFar = (until: number) => !optionsOf(lines.slice(0, until));
    /** "I. ..." and "II. ..." in a question that has its options, such as "Only I", below them. */
    const isListed = (index: number) => {
      const heading = readHeading(lines[index].text)!;
      if (heading.isMajor || !ROMAN_HEADING.test(lines[index].text) || isOrder(cut(lines[index], heading.to))) return false;
      const end = lines.findIndex(
        (line, i) => i > index && (isOrder(line) || ANSWER.test(line.text) || EXPLANATION.test(line.text) || readHeading(line.text)?.isMajor)
      );
      const rest = optionsOf(lines.slice(index + 1, end < 0 ? undefined : end));
      return rest !== null && !rest.error;
    };
    let stop = 1;
    while (stop < lines.length) {
      const line = lines[stop];
      if ((headingAt(lines, stop) && !(isTypedSoFar(stop) && isListed(stop))) || orders.has(start.line + stop) || ANSWER.test(line.text) || EXPLANATION.test(line.text)) break;
      if (CHOSEN.test(line.text) && !isTypedSoFar(stop)) break;
      if (isOrder(line)) {
        // "Choose the best answer." may also be a line of the question, with its options below.
        const rest = optionsOf(lines.slice(stop + 1));
        if (!isTypedSoFar(stop) || !rest || isPassageOrder(line.text)) break;
      }
      stop++;
    }

    const found = optionsOf(lines.slice(0, stop));
    const { region, left } = splitAfterOptions(lines.slice(0, stop), found);
    const draft = this.addDraft(start.number, region, found);
    draft.raw = rawOf([block[0], ...region.slice(1)]);

    this.previous = draft;
    for (const line of left) this.leave(line);
    if (left.length > 0) draft.issues.push('Ngay sau câu này có đoạn chữ web không biết thuộc về đâu.');
    const after = this.readAnswerLines(draft, lines, stop, orders, start.line);
    this.readBetween(lines.slice(after), orders, start.line + after);
  }

  /** The lines "Đáp án:" and "Lời giải:" below a question. Returns where they end. */
  private readAnswerLines(draft: Draft, lines: Line[], from: number, orders: Set<number>, offset: number): number {
    let i = from;
    while (i < lines.length) {
      const { text } = lines[i];
      const answer = ANSWER.exec(text);
      const explanation = EXPLANATION.exec(text);
      if (answer) {
        addAnswer(draft, ANSWER_LINE, written(lines[i], answer[0].length));
        this.addNotes(draft, [lines[i++]]);
      } else if (CHOSEN.test(text)) addExplanation(draft, [lines[i++]]);
      else if (explanation) {
        const first = i++;
        while (i < lines.length && !ANSWER.test(lines[i].text) && !headingAt(lines, i) && !orders.has(offset + i)) {
          // An explanation may well say "Đọc ..."; a real instruction stands right above the next question.
          if (isOrder(lines[i]) && (i === lines.length - 1 || isPassageOrder(lines[i].text))) break;
          i++;
        }
        const own = [cut(lines[first], explanation[0].length), ...lines.slice(first + 1, i)];
        addExplanation(draft, own.filter((line) => line.text.trim()));
        this.addNotes(draft, own);
      } else break;
    }
    return i;
  }

  private addNotes(draft: Draft, lines: Line[]) {
    draft.issues.push(...lines.flatMap((line) => line.notes.map((note) => NOTES[note])));
  }

  private addDraft(number: number, region: Line[], found: FoundOptions | null): Draft {
    const runs = join(region);
    const promptRuns = sliceRuns(runs, 0, found && !found.error ? found.start : Infinity);
    const draft: Draft = {
      number,
      part: this.part,
      options: found?.options.map(optionText) ?? [],
      prompt: toMarked(promptRuns, { bold: commonStyle(promptRuns, 'bold') !== true }),
      lead: '',
      passage: null,
      marks: found && !found.error ? readMarks(found.options) : null,
      sources: [],
      explanations: [],
      issues: [],
      raw: '',
      error: found?.error ?? null,
    };
    this.addNotes(draft, region);
    if (literalMarks(plainText(runs))) draft.issues.push(LITERAL_MARKS);
    if (isPartly(promptRuns, 'color') || isPartly(promptRuns, 'highlight')) {
      draft.issues.push('Có chữ tô màu trong đề, có thể là đáp án bị lộ.');
    }
    if (!found && /(^|\n)\s*a\s?[.)]/.test(plainText(runs)) && /(^|\s)b\s?[.)]/.test(plainText(runs))) {
      draft.issues.push('Lựa chọn viết bằng chữ thường (a, b, c): web chỉ nhận A, B, C.');
    }
    const pairs = region.find((line, i) => i > 0 && !isOptionCell(region, i) && readPairs(line.text).length >= MANY_PAIRS);
    if (pairs) draft.issues.push(`Dòng "${rawOf([pairs])}" trong câu này không rõ là một phần của đề hay là đáp án.`);
    if (!found && looksLikeOptions(halfWidth(plainText(runs)))) {
      draft.issues.push('Có vẻ có lựa chọn A, B, C nhưng web không đọc được.');
    }
    if (!draft.error && !draft.prompt && draft.options.every((option) => !option)) {
      const hasNotes = region.some((line) => line.notes.length > 0);
      if (draft.options.length === 0 || hasNotes) {
        draft.error = hasNotes ? 'Câu chỉ có ảnh, công thức hoặc ký hiệu.' : 'Câu không có chữ nào.';
      }
    }
    this.drafts.push(draft);

    const { group } = this;
    if (group?.range && number > group.range[1]) this.group = null;
    if (this.group) {
      this.group.questions.push(draft);
      if (!this.group.isPassage) draft.lead = this.group.text;
      if (this.hasUnknown) draft.issues.push('Giữa câu dẫn và câu này có đoạn chữ web không biết thuộc về đâu.');
      this.hasUnknown = false;
    }
    return draft;
  }

  // -------------------------------------------------------------- Answers after the questions

  private readKey(lines: Line[], body: Line[]) {
    const known = new Set(body.flatMap(({ text }) => [plainKey(text), plainKey(afterHeading(text))]));
    const hasWords = lines.some(({ text }) => QUESTION.test(text));
    const headings = (from: Line[], isMajor: boolean) =>
      from.flatMap(({ text }) => readHeading(text) ?? []).filter((heading) => heading.isMajor === isMajor);
    // "I." in the key means "PART 1" only when nothing else in the exam can be meant.
    const usesSmallHeadings =
      !this.hasMajorParts ||
      (headings(lines, true).length === 0 &&
        headings(body, false).length === 0 &&
        headings(lines, false).every((heading) => this.drafts.some((draft) => draft.part?.part === heading.part)));
    let mode: Mode = 'letters';
    let part: Heading | null = null;
    let entry: KeyEntry | null = null;
    let isRepeating = false;
    const entries: KeyEntry[] = [];
    const open = (number: number, line: Line | null) => {
      entry = { number, part, mode, lines: line ? [line] : [] };
      entries.push(entry);
      isRepeating = false;
    };
    const pairs = new KeyPairs();
    /** Shown after all answers were read, as lines or whole tables. */
    const skipped: (Line | string)[] = [];

    for (let i = 0; i < lines.length; i++) {
      const original = lines[i];
      const { cell } = original;
      if (cell && lines[i - 1]?.cell?.table !== cell.table) {
        let end = i;
        while (lines[end]?.cell?.table === cell.table) end++;
        const rows = toRows(lines.slice(i, end));
        const isTall = lines.slice(i, end).some((line) => line.cell?.isTall);
        const table = isTall ? null : readKeyTable(rows);
        if (table) {
          const isKey = mode !== 'letters' || rows.some((row) => row.some(isAnswerName));
          const used = table.filter(({ text: answer }) => isKey || /^\s*[A-H]\s*[.)]?\s*$/.test(halfWidth(answer)));
          for (const { number, text: answer } of used) pairs.add(number, part, answer);
          if (used.length < table.length) skipped.push(rows.map((row) => row.join(' | ')).join('\n'));
          entry = null;
          i = end - 1;
          continue;
        }
        const isOfExams = hasManyAnswerColumns(rows);
        const isExplaining = entry !== null && !isKeyMode((entry as KeyEntry).mode);
        const hasEntries = lines.slice(i, end).some(({ text }) => readPairs(text).length > 0 || startsEntry(text));
        if (isOfExams || isTall || !(isExplaining || hasEntries)) {
          if (isOfExams) this.notes.push('Bảng đáp án có nhiều mã đề nên web không đọc. Hãy chỉ giữ cột của mã đề này.');
          if (lines.slice(i, end).some(({ text }) => !known.has(plainKey(text)))) {
            skipped.push(rows.map((row) => row.join(' | ')).join('\n'));
          }
          entry = null;
          i = end - 1;
          continue;
        }
      }
      // What stands behind a title or the name of a part is read as a line of its own.
      const title = readTitle(original.text);
      // "Lời giải" or "Đáp án: 1-C, 2-A" may also stand inside the solution of one question.
      if (title && !(entry && !isKeyMode((entry as KeyEntry).mode) && title.isWeak)) {
        mode = title.mode;
        entry = null;
        lines[i] = cut(lines[i], title.to);
        if (!lines[i].text.trim()) continue;
      }
      const heading = headingAt(lines, i);
      if (heading) {
        if (heading.isMajor || usesSmallHeadings) part = heading;
        entry = null;
        lines[i] = cut(lines[i], heading.to);
        if (!lines[i].text.trim()) continue;
      }
      const line = lines[i];
      const { text } = line;
      const current = entry as KeyEntry | null;
      const linePairs = readPairs(text);
      if (linePairs.length > 0) {
        for (const { number, letter } of linePairs) pairs.add(number, part, letter);
        entry = null;
        if (linePairs.length === 1) open(linePairs[0].number, null);
        continue;
      }
      const word = QUESTION.exec(text);
      const bare = !word && (isKeyMode(mode) || !hasWords) ? BARE_QUESTION.exec(text) : null;
      const label = word ?? bare;
      const number = Number(word?.[2] ?? bare?.[1]);
      if (label && (word || !current || isKeyMode(current.mode) || number === current.number + 1)) {
        // "13. went    14. gone"
        const cuts = isKeyMode(mode) ? [...text.matchAll(/(?<=\t ?| {2})(\d{1,3})\s*[.)]\s/g)] : [];
        const inOrder = cuts.filter((match, index) => Number(match[1]) === number + index + 1);
        const bounds = inOrder.map((match) => match.index);
        const found = [
          { number, line: cut(line, label[0].length, bounds[0]) },
          ...inOrder.map((match, index) => ({
            number: Number(match[1]),
            line: cut(line, match.index + match[0].length, bounds[index + 1]),
          })),
        ];
        // "1. went 2. gone": only a tab or more spaces show where an answer ends.
        const isRunOn = found.some(
          (piece) =>
            isKeyMode(mode) &&
            [...piece.line.text.matchAll(/\s(\d{1,3})\s*[.)](?!\d)/g)].some((match) => Number(match[1]) === piece.number + 1)
        );
        if (!known.has(plainKey(text)) && (isRunOn || isJumble(text, found.map((piece) => piece.line.text)))) {
          skipped.push(original);
          entry = null;
        } else for (const piece of found) open(piece.number, piece.line);
      } else if (!known.has(plainKey(text)) && isJumble(text, [text.slice(ANSWER.exec(text)?.[0].length ?? 0)])) {
        skipped.push(original);
      } else if (isOrder(line) && !(current && !isPassageOrder(text) && !known.has(plainKey(text)))) {
        // The exam printed once more, with its instructions and passages.
        entry = null;
        isRepeating = true;
        if (!known.has(plainKey(text))) skipped.push(original);
      } else if (current && !isRepeating) current.lines.push(line);
      else if (!known.has(plainKey(text))) skipped.push(original);
    }

    const foreign: number[] = [];
    const missing = new Set<number>();
    for (const { number, part: keyPart, text } of pairs.list) {
      const draft = this.match(number, keyPart, missing);
      if (draft) addAnswer(draft, 'bảng đáp án', text);
    }
    for (const found of entries) {
      if (found.lines.length === 0) continue;
      if (!this.readEntry(found, missing)) foreign.push(found.number);
    }
    for (const item of skipped) {
      if (typeof item === 'string') this.leaveText(item);
      else this.leave(item);
    }
    if (foreign.length > 0) this.reportForeign(foreign);
    for (const number of foreign) missing.delete(number);
    if (missing.size > 0) {
      this.notes.push(`Phần đáp án có câu ${[...missing].join(', ')} nhưng web không đọc được câu đó trong đề.`);
    }
  }

  /** The question an answer is for. When numbers repeat, both sides have to say which part they mean. */
  private match(number: number, part: Heading | null, missing: Set<number>): Draft | null {
    const same = this.drafts.filter((draft) => draft.number === number);
    if (same.length === 0) {
      missing.add(number);
      return null;
    }
    const found = same.filter((draft) => (part && draft.part ? part.part === draft.part.part : same.length === 1));
    if (found.length === 1) return found[0];
    for (const draft of same) {
      draft.issues.push('Số câu này bị lặp trong file nên không ghép được với phần đáp án.');
    }
    return null;
  }

  /** False when it is a question of its own, not the answer to one that was read. */
  private readEntry({ number, part, mode, lines }: KeyEntry, missing: Set<number>): boolean {
    let stop = lines.findIndex(({ text }) => ANSWER.test(text) || EXPLANATION.test(text) || CHOSEN.test(text));
    if (stop < 0) stop = lines.length;
    const found = optionsOf(lines.slice(0, stop));
    const isReprint = found !== null && found.options.length > 1;
    const options = found?.options.map(optionText) ?? [];
    // Many questions have the same options: "go, goes, going, gone".
    const prompt = isReprint ? lettersOf(plainText(sliceRuns(join(lines.slice(0, stop)), 0, found.start))) : '';
    const isSame = (draft: Draft) =>
      draft.options.length === options.length &&
      options.every((option, i) => plainKey(option) === plainKey(draft.options[i])) &&
      (prompt === '' || prompt === lettersOf(draft.prompt));
    if (isReprint) {
      const twins = this.drafts.filter((other) => other.number === number && isSame(other));
      if (twins.length === 0) return false;
      if (twins.length > 1) {
        this.match(number, part, missing);
        return true;
      }
    }
    const draft = isReprint
      ? this.drafts.find((other) => other.number === number && isSame(other))!
      : this.match(number, part, missing);
    if (!draft) return true;

    let rest = lines;
    if (isReprint) {
      const { picks, hasMany, isPartial } = readMarks(found.options);
      // Bold alone says too little here: nothing shows how the rest of the file uses it.
      if (!hasMany && !isPartial) draft.sources.push(...picks.filter((pick) => !pick.isBold).map(({ index }) => ({ name: 'lời giải', index })));
      const { region } = splitAfterOptions(lines.slice(0, stop), found);
      rest = lines.slice(region.length);
    } else if (draft.prompt && plainKey(toMarked(lines[0].runs)) === plainKey(draft.prompt.split('\n')[0])) {
      const count = draft.prompt.split('\n').length;
      rest = lines.slice(count);
    } else if (mode === 'letters' && !(draft.options.length > 0 && readsAsAnswer(written(lines[0])))) {
      return false;
    } else if (draft.options.length > 0) {
      const value = written(lines[0], ANSWER.exec(lines[0].text)?.[0].length);
      if (readChoice(value, draft.options)) {
        addAnswer(draft, isKeyMode(mode) ? 'bảng đáp án' : 'lời giải', value);
        rest = lines.slice(1);
      }
    } else if (mode === 'key' && !ANSWER.test(lines[0].text) && !EXPLANATION.test(lines[0].text)) {
      addAnswer(draft, 'bảng đáp án', written(lines[0]));
      rest = lines.slice(1);
    }

    let explained: Line[] = [];
    for (const line of rest) {
      const answer = ANSWER.exec(line.text);
      if (answer) addAnswer(draft, 'lời giải', written(line, answer[0].length));
      else explained.push(cut(line, EXPLANATION.exec(line.text)?.[0].length ?? 0));
    }
    explained = explained.filter((line) => line.text.trim());
    if (explained.length > 0) addExplanation(draft, explained);
    return true;
  }

  // -------------------------------------------------------------- Result

  private finish(): ImportedExam {
    const passages: ImportedPassage[] = [];
    for (const group of this.groups) this.finishGroup(group, passages);

    const choices = this.drafts.filter((draft) => draft.marks);
    const boldCount = choices.filter(({ marks }) => marks!.picks.some((pick) => pick.isBold)).length;
    const trustsBold = boldCount * 2 >= choices.length;

    const count = (number: number) => this.drafts.filter((draft) => draft.number === number).length;
    const exam: Omit<ImportedExam, 'problem'> = { questions: [], passages, unreadable: [], unused: this.unused, notes: this.notes };
    for (const draft of this.drafts) {
      const place = `Câu ${draft.number}${draft.part && count(draft.number) > 1 ? ` (${draft.part.title})` : ''}`;
      if (draft.error) {
        exam.unreadable.push({ place, text: draft.raw, reason: draft.error });
        continue;
      }
      const { answers, source } = decide(draft, trustsBold);
      const prompt = [draft.lead, draft.prompt].filter(Boolean).join('\n');
      if (!prompt) draft.issues.push('Câu này không có đề.');
      if (draft.options.some((option) => !option)) draft.issues.push('Có lựa chọn không có chữ.');
      exam.questions.push({
        place,
        type: draft.options.length > 0 ? 'SingleChoice' : 'TypedAnswer',
        prompt,
        options: draft.options,
        answers,
        answerSource: source,
        explanation: [...new Set(draft.explanations)].join('\n'),
        passage: draft.passage,
        issues: draft.issues,
      });
    }
    // Every question of a passage may be unreadable.
    const used = passages.map((_, index) => index).filter((index) => exam.questions.some(({ passage }) => passage === index));
    exam.passages = used.map((index) => passages[index]);
    for (const question of exam.questions) {
      if (question.passage !== null) question.passage = used.indexOf(question.passage);
    }
    return finishExam(exam, this.restarts);
  }

  private finishGroup({ text, range, isPassage, passageLines, questions }: Group, passages: ImportedPassage[]) {
    if (questions.length === 0) {
      this.unused.push({ place: 'Câu dẫn không có câu nào', text: [text, rawOf(passageLines)].filter(Boolean).join('\n') });
      return;
    }
    const [first] = questions;
    if (range) {
      const [from, to] = range;
      const numbers = questions.map(({ number }) => number);
      const isExact = numbers.length === to - from + 1 && numbers.every((number, index) => number === from + index);
      if (!isExact) {
        first.issues.push(`Câu dẫn ghi câu ${from} đến ${to}, nhưng web đọc được câu ${numbers.join(', ')} trong nhóm này.`);
      }
    }
    if (!isPassage) return;
    const content = textOf(passageLines, '\n\n');
    if (!content) {
      for (const draft of questions) {
        draft.issues.push('Câu này thuộc một bài đọc nhưng web không đọc được bài đọc đó.');
        if (!draft.prompt) draft.lead = text;
      }
      this.addNotes(first, passageLines);
      return;
    }
    if (!range) first.issues.push('Đề không ghi bài đọc dùng cho những câu nào: hãy xem câu cuối của bài đọc có đúng không.');
    this.addNotes(first, passageLines);
    if (literalMarks(rawOf(passageLines))) first.issues.push(LITERAL_MARKS);
    passages.push({ lead: text, title: '', content, source: '' });
    for (const draft of questions) {
      draft.passage = passages.length - 1;
      if (draft.prompt) continue;
      draft.prompt =
        draft.options.length > 0
          ? `Chọn đáp án đúng cho chỗ trống (${draft.number}) trong bài đọc.`
          : `Điền vào chỗ trống (${draft.number}) trong bài đọc.`;
      const plain = halfWidth(plainText(join(passageLines)));
      const { number } = draft;
      if (!new RegExp(`[([]\\s*${number}\\s*[)\\]]|(?<!\\d)${number}\\s*[.)]?\\s*(?:_{2}|\\.{3}|…)|(?:_{2}|\\.{3}|…)\\s*${number}(?!\\d)`).test(plain)) {
        draft.issues.push(`Không thấy chỗ trống (${number}) trong bài đọc.`);
      }
    }
  }
}

const isKeyMode = (mode: Mode) => mode === 'key' || mode === 'letters';

interface KeyEntry {
  number: number;
  part: Heading | null;
  mode: Mode;
  lines: Line[];
}

class KeyPairs {
  readonly list: { number: number; part: Heading | null; text: string }[] = [];
  add(number: number, part: Heading | null, text: string) {
    this.list.push({ number, part, text });
  }
}

/** The lines of the options, and those after them that belong to something else. */
function splitAfterOptions(lines: Line[], found: FoundOptions | null): { region: Line[]; left: Line[] } {
  if (found && !found.error) {
    let position = 0;
    const count = lines.findIndex((line, index) => {
      position += line.text.length + (index === 0 ? 0 : 1);
      return position >= found.end;
    });
    return { region: lines.slice(0, count + 1), left: lines.slice(count + 1) };
  }
  // More lines of a question without options, except one that looks like a heading.
  const isBold = (line: Line) => line.text.trim() !== '' && commonStyle(line.runs, 'bold') === true;
  const heading = found || isBold(lines[0]) ? -1 : lines.findIndex((line, index) => index > 0 && isBold(line));
  return heading < 0 ? { region: lines, left: [] } : { region: lines.slice(0, heading), left: lines.slice(heading) };
}

/** Three or more pairs with something else among them: which answer belongs to what is not guessed. */
function isJumble(text: string, pieces: string[]): boolean {
  if (countPairs(text) < MANY_PAIRS) return false;
  // "5. 1-C, 2-A" is the answer to a question with items to match.
  if (pieces.length === 1 && readPairs(pieces[0]).length > 0) return false;
  return pieces.some((piece) => countPairs(piece) > 0 || (/^\s*[A-H](?!\p{L})/u.test(piece) && !/^\s*[A-H]\s*[.,;|]?\s*$/.test(piece)));
}

/** "1. went", but not a number alone. */
const startsEntry = (text: string) => {
  const label = QUESTION.exec(text) ?? BARE_QUESTION.exec(text);
  return label !== null && text.slice(label[0].length).trim() !== '';
};

/** "A go  B goes  C going" has labels that are not read. */
function looksLikeOptions(text: string): boolean {
  let rest = text;
  for (const label of [/^\s*A(?![\p{L}\p{N}])/mu, /\sB(?![\p{L}\p{N}])/u, /\sC(?![\p{L}\p{N}])/u]) {
    const match = label.exec(rest);
    if (!match || (rest !== text && !/[\p{L}\p{N}]/u.test(rest.slice(0, match.index)))) return false;
    rest = rest.slice(match.index + match[0].length);
  }
  return /[\p{L}\p{N}]/u.test(rest);
}

/** The texts of the cells. Empty rows have no lines at all. */
function toRows(lines: Line[]): string[][] {
  const rows: string[][] = [];
  for (const line of lines) {
    const { row: index, column } = line.cell!;
    const row = (rows[index] ??= []);
    const text = written(line).trim();
    row[column] = row[column] ? `${row[column]}\n${text}` : text;
  }
  return rows.filter((row) => row !== undefined).map((row) => Array.from(row, (text) => text ?? ''));
}

const isNumber = (text: string | undefined) => /^(?:câu\s*)?\d{1,3}\s*[.:)、]?$/i.test(halfWidth(text ?? ''));

/** One number and several letters in most rows: the answers of several exams side by side, or below each other. */
function hasManyAnswerColumns(rows: string[][]): boolean {
  const count = (row: string[], test: (text: string) => boolean) => row.filter(test).length;
  const answers = rows.filter((row) => count(row, (text) => /^[A-H]$/.test(halfWidth(text))) >= 2 && count(row, isNumber) <= 1);
  return answers.length > Math.max(1, rows.filter((row) => count(row, isNumber) >= 2).length);
}

const isAnswerName = (text: string | undefined) => /^(?:đáp án(?: đúng)?|đ\/?a|answers?|keys?)\s*:?$/i.test(text ?? '');
const isNumberName = (text: string | undefined) => /^(?:câu|số câu|câu số|question|stt)\s*:?$/i.test(text ?? '');
const isPointsName = (text: string | undefined) => /^(?:điểm|số điểm|thang điểm|points?|score)\s*:?$/i.test(text ?? '');

type Answers = { number: number; text: string }[];

/**
 * A table with rows of numbers above rows of answers, or with numbers and answers side by side. The names of its rows or
 * columns tell which; without them only one way may be possible, as "1 | 2" above "3 | 4" is either.
 */
function readKeyTable(all: string[][]): Answers | null {
  const width = Math.max(...all.map((row) => row.length));
  // Merged cells leave columns without any text.
  const columns = Array.from({ length: width }, (_, column) => column).filter((column) => all.some((row) => row[column]));
  const rows = all.map((row) => columns.map((column) => row[column] ?? ''));
  const toNumber = (text: string) => Number(/\d+/.exec(halfWidth(text))![0]);

  const down = (): Answers | null => {
    const [first] = rows;
    const isNamed = first.some(isNumberName) && first.some(isAnswerName);
    if (isNamed ? !first.every((name) => !name || isNumberName(name) || isAnswerName(name) || isPointsName(name)) : columns.length % 2) return null;
    const answerColumns = columns.flatMap((_, column) => ((isNamed ? isAnswerName(first[column]) : column % 2) ? [column] : []));
    const answers: Answers = [];
    // The names may stand there once more on the next page.
    for (const row of rows.slice(Number(isNamed)).filter((row) => !row.every((text) => !text || isNumberName(text) || isAnswerName(text)))) {
      for (const column of answerColumns) {
        const [number, text] = [row[column - 1] ?? '', row[column]];
        if (!number && !text) continue;
        if (!isNumber(number)) return null;
        if (text) answers.push({ number: toNumber(number), text });
      }
    }
    return answers;
  };

  const across = (): Answers | null => {
    const isNamed = isNumberName(rows[0][0]) && isAnswerName(rows[1]?.[0]);
    if (rows.length % 2) return null;
    const answers: Answers = [];
    for (let i = 0; i < rows.length; i += 2) {
      const [numbers, texts] = [rows[i], rows[i + 1]].map((row) => row.slice(Number(isNamed)));
      if (!numbers.some(isNumber) || !numbers.every((text, column) => isNumber(text) || (!text && !texts[column]))) return null;
      numbers.forEach((number, column) => {
        if (texts[column]) answers.push({ number: toNumber(number), text: texts[column] });
      });
    }
    return answers;
  };

  const found = [down(), across()].filter((answers) => answers !== null && answers.length > 0);
  return found.length === 1 ? found[0] : null;
}

/** Compares everything the file says about the answer. Any doubt leaves it empty, and says why. */
function decide({ options, marks, sources, issues }: Draft, trustsBold: boolean): { answers: string[]; source: string | null } {
  const none = { answers: [], source: null };
  if (options.length === 0) {
    const key = (answers: string[]) => JSON.stringify(answers.map(plainKey).sort());
    if (new Set(sources.map(({ typed }) => key(typed ?? []))).size > 1) {
      issues.push(`Đáp án trái nhau: ${sources.map(({ name, typed }) => `${name} ghi "${typed?.join('; ')}"`).join(', ')}.`);
      return none;
    }
    return sources.length > 0 ? { answers: sources[0].typed ?? [], source: sources[0].name } : none;
  }

  const picks = marks?.picks ?? [];
  const all = [...sources, ...picks];
  if (marks?.hasMany) {
    issues.push('Có hơn một lựa chọn được đánh dấu.');
    return none;
  }
  if (sources.some(({ index }) => index === -1)) {
    issues.push('Đáp án ghi trong file không có trong các lựa chọn của câu.');
    return none;
  }
  if (new Set(all.map(({ index }) => index)).size > 1) {
    const said = new Set(all.map(({ name, index }) => `${name} chỉ ${String.fromCharCode(65 + index!)}`));
    issues.push(`Đáp án trái nhau: ${[...said].join(', ')}.`);
    return none;
  }
  if (all.length === 0) {
    if (marks?.isUnclear) issues.push('Có lựa chọn được tô màu một phần hoặc gạch chân cả dòng, không rõ có phải đáp án không.');
    return none;
  }
  if (marks?.isPartial && sources.length === 0) {
    issues.push('Có lựa chọn khác được đánh dấu một phần, không rõ lựa chọn nào là đáp án.');
    return none;
  }
  if (!trustsBold && sources.length === 0 && picks.every((pick) => pick.isBold)) {
    issues.push('Có một lựa chọn in đậm, nhưng phần lớn câu khác không đánh dấu đáp án bằng chữ đậm.');
    return none;
  }
  return { answers: [options[all[0].index!]], source: [...new Set(all.map(({ name }) => name))].join(', ') };
}

/** Finds the questions, passages and answers in the paragraphs of a Word file. */
export function readExamText(paragraphs: Paragraph[]): ImportedExam {
  return new ExamReader(toLines(paragraphs)).read();
}
