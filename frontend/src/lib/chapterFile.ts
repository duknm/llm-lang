// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nhận loại câu NumberAnswer
// 2026-12-28: danh sách quá giới hạn chỉ báo một lỗi; chặn số ngoài Int32; quiz sai kiểu thì nói tên trường
// 2026-12-28: tạo file, đọc và kiểm tra cấu trúc file chương (docs/CONTENT-FORMAT.md)

import { withItemPlace } from '@/api/client';
import { cleanWord, MAX_WORDS } from '@/lib/lessonWords';
import { MAX_PASSAGES, MAX_QUESTIONS } from '@/lib/quizPassages';
import { decodeCsv } from '@/lib/wordCsv';
import type { ImportChaptersInput, ImportLessonInput } from '@/types/api';

export const MAX_CHAPTER_FILE_BYTES = 5 * 1024 * 1024;

const FORMAT = 'llmoon-chapters';
const FORMAT_VERSION = 1;

/** Same limits as ImportChaptersRequestValidator. */
const MAX_CHAPTERS = 20;
const MAX_LESSONS_PER_CHAPTER = 100;
const MAX_LESSONS = 200;

/** For `withItemPlace`: an error always starts at a chapter. */
export const CHAPTER_ITEM_LABELS = { chapters: 'Chương', lessons: 'bài', words: 'từ', questions: 'câu', passages: 'bài đọc' };

type ImportedWord = NonNullable<ImportLessonInput['words']>[number];
type Fields = Record<string, Field>;
interface Field {
  /** An object or a list of objects has the fields of those objects. A list beyond its limit is one error. */
  kind:
    | 'text'
    | 'integer'
    | 'texts'
    | 'questionType'
    | { object: Fields }
    | { list: Fields; limit?: { max: number; message: (count: number) => string } };
  isRequired?: true;
}

const text: Field = { kind: 'text' };
const requiredText: Field = { kind: 'text', isRequired: true };
const integer: Field = { kind: 'integer' };

const WORD: Fields = { text: requiredText, textAlt: text, reading: text, meaningVi: requiredText, example: text };
const PASSAGE: Fields = { title: text, content: requiredText, source: text };
const QUESTION: Fields = {
  type: { kind: 'questionType', isRequired: true },
  prompt: requiredText,
  audioText: text,
  options: { kind: 'texts' },
  answers: { kind: 'texts', isRequired: true },
  explanation: text,
  wordText: text,
  passageIndex: integer,
};
const QUIZ: Fields = {
  passPercent: integer,
  timeLimitMinutes: integer,
  passages: {
    kind: {
      list: PASSAGE,
      limit: { max: MAX_PASSAGES, message: (count) => `Quiz tối đa ${MAX_PASSAGES} bài đọc, bài này có ${count} bài đọc.` },
    },
  },
  questions: {
    kind: {
      list: QUESTION,
      limit: { max: MAX_QUESTIONS, message: (count) => `Quiz tối đa ${MAX_QUESTIONS} câu hỏi, bài này có ${count} câu.` },
    },
    isRequired: true,
  },
};
const LESSON: Fields = {
  title: requiredText,
  contentMarkdown: text,
  videoUrl: text,
  words: {
    kind: {
      list: WORD,
      limit: { max: MAX_WORDS, message: (count) => `Mỗi bài tối đa ${MAX_WORDS} từ, bài này có ${count} từ.` },
    },
  },
  quiz: { kind: { object: QUIZ } },
};
const CHAPTER: Fields = { title: requiredText, lessons: { kind: { list: LESSON }, isRequired: true } };
const FILE: Fields = {
  format: requiredText,
  formatVersion: { kind: 'integer', isRequired: true },
  chapters: { kind: { list: CHAPTER }, isRequired: true },
};

/** The API holds whole numbers in 32 bits, and answers larger ones in English. */
const fitsInt32 = (value: unknown) => typeof value !== 'number' || (value >= -(2 ** 31) && value < 2 ** 31);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const TYPES = ['SingleChoice', 'TypedAnswer', 'NumberAnswer'];

const VALUES: Record<Extract<Field['kind'], string>, { matches: (value: unknown) => boolean; expected: string }> = {
  text: { matches: (value) => typeof value === 'string', expected: 'chữ trong dấu ngoặc kép' },
  integer: { matches: Number.isInteger, expected: 'số nguyên, không có dấu ngoặc kép' },
  texts: {
    matches: (value) => Array.isArray(value) && value.every((item) => typeof item === 'string'),
    expected: 'danh sách chữ, dạng ["...", "..."]',
  },
  questionType: { matches: (value) => TYPES.includes(value as string), expected: '"SingleChoice", "TypedAnswer" hoặc "NumberAnswer"' },
};

/**
 * Checks names and types only: what the texts may be is up to the API. It must be done here, because the API ignores
 * unknown names, and answers wrong types in English.
 * Returns the object without the fields that are null, which count as left out.
 */
function readObject(value: unknown, fields: Fields, path: string, report: (path: string, message: string) => void) {
  const result: Record<string, unknown> = {};
  if (!isObject(value)) {
    report(path, 'Phải là một nhóm trường, dạng { ... }.');
    return result;
  }
  for (const name of Object.keys(value)) {
    if (!Object.keys(fields).includes(name)) report(path, `Không có trường "${name}".`);
  }
  for (const [name, { kind, isRequired }] of Object.entries(fields)) {
    const field = value[name] ?? null;
    const fieldPath = path ? `${path}.${name}` : name;
    if (field === null) {
      if (isRequired) report(path, `Thiếu trường "${name}".`);
    } else if (typeof kind === 'string') {
      if (!VALUES[kind].matches(field)) report(path, `Trường "${name}" phải là ${VALUES[kind].expected}.`);
      else if (!fitsInt32(field)) report(path, `Số ở trường "${name}" quá lớn hoặc quá nhỏ.`);
      else result[name] = field;
    } else if ('object' in kind) {
      if (isObject(field)) result[name] = readObject(field, kind.object, fieldPath, report);
      else report(path, `Trường "${name}" phải là một nhóm trường, dạng { ... }.`);
    } else if (Array.isArray(field)) {
      if (kind.limit && field.length > kind.limit.max) report(path, kind.limit.message(field.length));
      else result[name] = field.map((item, index) => readObject(item, kind.list, `${fieldPath}[${index}]`, report));
    } else {
      report(path, `Trường "${name}" phải là một danh sách, dạng [ ... ].`);
    }
  }
  return result;
}

/** Beyond these limits every item could add errors of its own, so nothing else is checked. */
function findSizeError(chapters: unknown): string | null {
  if (!Array.isArray(chapters)) return null;
  if (chapters.length > MAX_CHAPTERS) {
    return `Mỗi lần nhập tối đa ${MAX_CHAPTERS} chương, file này có ${chapters.length} chương.`;
  }
  const counts = chapters.map((chapter) => (isObject(chapter) && Array.isArray(chapter.lessons) ? chapter.lessons.length : 0));
  const tooLong = counts.findIndex((count) => count > MAX_LESSONS_PER_CHAPTER);
  if (tooLong >= 0) return `Mỗi chương tối đa ${MAX_LESSONS_PER_CHAPTER} bài, chương ${tooLong + 1} có ${counts[tooLong]} bài.`;
  const total = counts.reduce((sum, count) => sum + count, 0);
  return total > MAX_LESSONS ? `Mỗi lần nhập tối đa ${MAX_LESSONS} bài, file này có ${total} bài.` : null;
}

/** The line that JSON.parse complains about, when the browser tells. The message can quote the file, so only its end counts. */
function jsonErrorLine(error: unknown, source: string): number | null {
  const message = error instanceof Error ? error.message : '';
  const line = /at line (\d+) column \d+ of the JSON data$/.exec(message);
  if (line) return Number(line[1]);
  const position = /at position (\d+)(?: \(line \d+ column \d+\))?$/.exec(message);
  return position && source.slice(0, Number(position[1])).split('\n').length;
}

export type ChapterFile = { input: ImportChaptersInput; errors: null } | { input: null; errors: string[] };

/** Without the empty fields, so that what is sent is never larger than the file: the API has the same limit. */
const importedWord = (word: Parameters<typeof cleanWord>[0]) =>
  Object.fromEntries(Object.entries(cleanWord(word)).filter(([, value]) => value !== null)) as unknown as ImportedWord;

/** Reads a file of chapters: what to send to the API, or everything that is wrong with its structure. */
export function readChapterFile(bytes: Uint8Array): ChapterFile {
  const fail = (...errors: string[]): ChapterFile => ({ input: null, errors });

  const source = decodeCsv(bytes);
  if (source === null) return fail('File này không phải UTF-8 nên chữ sẽ bị hỏng. Hãy lưu lại file với bảng mã UTF-8.');
  if (!source.trim()) return fail('File này không có dữ liệu.');

  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch (error) {
    const line = jsonErrorLine(error, source);
    return fail(
      `File không phải JSON hợp lệ${line ? `, lỗi ở khoảng dòng ${line}` : ''}. Hay gặp: thiếu hoặc thừa dấu phẩy, dấu " trong chữ phải viết \\", xuống dòng trong chữ phải viết \\n.`
    );
  }

  if (!isObject(data) || data.format !== FORMAT) {
    return fail(`Đây không phải file chương của LLMoon: đầu file cần có "format": "${FORMAT}".`);
  }
  if (data.formatVersion !== FORMAT_VERSION) {
    return fail(`Trang này chỉ đọc được "formatVersion": ${FORMAT_VERSION}. Nếu file dùng phiên bản mới hơn, hãy tải lại trang rồi thử lại.`);
  }
  const sizeError = findSizeError(data.chapters);
  if (sizeError) return fail(sizeError);

  const errors: string[] = [];
  const { chapters } = readObject(data, FILE, '', (path, message) =>
    errors.push(withItemPlace(path, message, CHAPTER_ITEM_LABELS))
  ) as unknown as ImportChaptersInput;
  if (errors.length > 0) return fail(...errors);

  return {
    input: {
      chapters: chapters.map((chapter) => ({
        ...chapter,
        lessons: chapter.lessons.map((lesson) => (lesson.words ? { ...lesson, words: lesson.words.map(importedWord) } : lesson)),
      })),
    },
    errors: null,
  };
}

/** What a lesson has besides its text, e.g. "4 từ · 5 câu · 1 bài đọc · 5 phút". */
export function describeLesson({ words, quiz }: ImportLessonInput): string {
  const parts = [
    words?.length && `${words.length} từ`,
    quiz && `${quiz.questions.length} câu`,
    quiz?.passages?.length && `${quiz.passages.length} bài đọc`,
    quiz?.timeLimitMinutes && `${quiz.timeLimitMinutes} phút`,
  ];
  return parts.filter(Boolean).join(' · ') || 'Chỉ có nội dung bài';
}

export function countContent({ chapters }: ImportChaptersInput) {
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const sum = (count: (lesson: ImportLessonInput) => number) => lessons.reduce((total, lesson) => total + count(lesson), 0);
  return {
    chapters: chapters.length,
    lessons: lessons.length,
    words: sum((lesson) => lesson.words?.length ?? 0),
    questions: sum((lesson) => lesson.quiz?.questions.length ?? 0),
  };
}
