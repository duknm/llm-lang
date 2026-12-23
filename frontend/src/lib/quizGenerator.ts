// LỊCH SỬ THAY ĐỔI
// 2026-12-23: câu nghe loại mọi dạng chữ có cách đọc trùng đáp án; so phiên âm bỏ qua ký hiệu IPA; câu gõ phiên âm nhận các cách ghép âm tiết
// 2026-12-23: tạo file

import { cleanText } from '@/lib/lessonWords';
import type { LessonWord, UpsertQuizInput } from '@/types/api';

export type GeneratedQuestion = UpsertQuizInput['questions'][number];

export type QuestionKind = 'chooseMeaning' | 'chooseWord' | 'listen' | 'typeWord' | 'typeReading';

export type SkipReason = 'noReading' | 'noWrongOption' | 'tooManyAnswers';

export interface GeneratedQuiz {
  questions: GeneratedQuestion[];
  /** How many words could not be used for a kind of question, and why. */
  skipped: { kind: QuestionKind; reason: SkipReason; count: number }[];
}

const OPTION_COUNT = 4;
/** Limit of UpsertQuizQuestionRequestValidator. */
const MAX_ANSWERS = 10;

/** What a learner could take for the same text: case and spaces do not matter. */
const textKey = (text: string) => cleanText(text).toLowerCase();
/** Spaces, apostrophes, syllable dots, stress marks and brackets are only a way of writing. */
const readingKey = (reading: string) => textKey(reading).replace(/[\s'‘’＇ʼ·.ˈˌ[\]-]/g, '');

/** "zhè / zhèi" has two readings, "/riːd/" has one. */
function readingsOf(word: LessonWord): string[] {
  return (word.reading ?? '')
    .split(/[/;；]/)
    .map((reading) => reading.replace(/[[\]]/g, '').trim())
    .filter((reading) => /\p{L}/u.test(reading));
}

/** "chào; xin chào" has the senses "chào" and "xin chào". */
const sensesOf = (word: LessonWord) =>
  textKey(word.meaningVi)
    .split(/[;,/；，、]/)
    .map((sense) => sense.trim())
    .filter(Boolean);
const formsOf = (word: LessonWord) => [word.text, word.textAlt ?? ''].map(textKey).filter(Boolean);

const overlaps = (a: string[], b: string[]) => a.some((value) => b.includes(value));
/** A meaning of separators only has no senses, but still equals itself. */
const shareMeaning = (a: LessonWord, b: LessonWord) =>
  textKey(a.meaningVi) === textKey(b.meaningVi) || overlaps(sensesOf(a), sensesOf(b));
const shareForm = (a: LessonWord, b: LessonWord) => overlaps(formsOf(a), formsOf(b));
const shareReading = (a: LessonWord, b: LessonWord) =>
  overlaps(readingsOf(a).map(readingKey), readingsOf(b).map(readingKey));

/** Keeps the first text of each key. */
function distinctBy(texts: string[], keyOf: (text: string) => string): string[] {
  const seen = new Set<string>();
  return texts.filter((text) => {
    const key = keyOf(text);
    return !seen.has(key) && seen.add(key);
  });
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** True when no word has a reading: listening questions then cannot leave out words that sound the same. */
export function hasNoReadings(words: LessonWord[]): boolean {
  return words.every((word) => readingsOf(word).length === 0);
}

function choice(
  word: LessonWord,
  prompt: string,
  answer: string,
  wrongOptions: string[],
  random: () => number,
  audioText: string | null = null
): GeneratedQuestion | SkipReason {
  const wrong = shuffle(
    distinctBy(wrongOptions, textKey).filter((option) => textKey(option) !== textKey(answer)),
    random
  ).slice(0, OPTION_COUNT - 1);
  if (wrong.length === 0) return 'noWrongOption';
  return {
    type: 'SingleChoice',
    prompt,
    audioText,
    options: shuffle([answer, ...wrong], random),
    answers: [answer],
    explanation: null,
    wordText: word.text,
  };
}

const APOSTROPHES = /['‘’＇ʼ]/g;

/** Longer readings are only accepted with all or no spaces: every added syllable doubles the ways to join them. */
const MAX_SYLLABLES_TO_JOIN = 4;

/** Pinyin puts an apostrophe before a joined syllable that starts with a, e or o, as in "nǚ'ér". */
const takesApostrophe = (syllable: string) => /^[aeo]/i.test(syllable.normalize('NFD'));

/** The ways to write the readings of a word. Grading does not ignore spaces, so each one is an answer of its own. */
function spellingsOf(word: LessonWord): { usual: string[]; partlyJoined: string[] } {
  const readings = readingsOf(word);
  // With several readings, the text as written is not something to type.
  const usual = readings.length === 1 ? [word.reading!.replace(APOSTROPHES, "'")] : [];
  const partlyJoined: string[] = [];

  for (const reading of readings) {
    const syllables = reading.replace(APOSTROPHES, ' ').split(' ').filter(Boolean);
    const gaps = syllables.length - 1;
    const join = (isJoined: (gap: number) => boolean, apostrophe: string) =>
      syllables.reduce((text, syllable, i) => {
        if (!isJoined(i - 1)) return `${text} ${syllable}`;
        return text + (takesApostrophe(syllable) ? apostrophe : '') + syllable;
      });

    usual.push(join(() => false, ''), join(() => true, "'"), join(() => true, ''));
    if (syllables.length > MAX_SYLLABLES_TO_JOIN) continue;
    for (let joined = 1; joined < 2 ** gaps - 1; joined++) {
      const isJoined = (gap: number) => Boolean(joined & (1 << gap));
      partlyJoined.push(join(isJoined, ''), join(isJoined, "'"));
    }
  }
  return { usual, partlyJoined };
}

function typed(word: LessonWord, prompt: string, accepted: string[]): GeneratedQuestion | SkipReason {
  const answers = distinctBy(accepted, textKey);
  // Leaving some out would mark a right answer as wrong.
  if (answers.length > MAX_ANSWERS) return 'tooManyAnswers';
  return { type: 'TypedAnswer', prompt, audioText: null, options: [], answers, explanation: null, wordText: word.text };
}

/**
 * One builder per kind. Whenever another word could also be a right answer, it is never a wrong option, and a typed
 * answer accepts it. `words` contains `word`.
 */
const BUILDERS: Record<
  QuestionKind,
  (word: LessonWord, words: LessonWord[], random: () => number) => GeneratedQuestion | SkipReason
> = {
  chooseMeaning(word, words, random) {
    // Every meaning of this written form is right, also when it is listed as several words.
    const right = words.filter((other) => shareForm(word, other));
    const wrong = words.filter((other) => !right.some((r) => shareForm(r, other) || shareMeaning(r, other)));
    return choice(word, `"${word.text}" nghĩa là gì?`, word.meaningVi, wrong.map((w) => w.meaningVi), random);
  },

  chooseWord(word, words, random) {
    const right = words.filter((other) => shareMeaning(word, other));
    const wrong = words.filter((other) => !right.some((r) => shareForm(r, other)));
    return choice(word, `Từ nào có nghĩa là "${word.meaningVi}"?`, word.text, wrong.map((w) => w.text), random);
  },

  listen(word, words, random) {
    const ignoreReadings = hasNoReadings(words);
    const right = words.filter((other) => shareForm(word, other));
    const hasReading = (w: LessonWord) => ignoreReadings || readingsOf(w).length > 0;
    if (!right.every(hasReading)) return 'noReading';
    // An option is a written form, so every reading listed for that form counts, not only the one of its row.
    const unsafeForms = new Set(
      words.filter((w) => !hasReading(w) || right.some((r) => shareForm(r, w) || shareReading(r, w))).flatMap(formsOf)
    );
    const wrong = words.filter((other) => !formsOf(other).some((form) => unsafeForms.has(form)));
    return choice(word, 'Nghe và chọn từ đúng.', word.text, wrong.map((w) => w.text), random, word.text);
  },

  typeWord(word, words) {
    const right = [word, ...words.filter((other) => other !== word && shareMeaning(word, other))];
    return typed(word, `Gõ từ có nghĩa là "${word.meaningVi}".`, right.flatMap((w) => [w.text, w.textAlt ?? '']).filter(Boolean));
  },

  typeReading(word, words) {
    if (readingsOf(word).length === 0) return 'noReading';
    const right = [word, ...words.filter((other) => other !== word && shareForm(word, other))];
    const spellings = right.map(spellingsOf);
    const usual = distinctBy(spellings.flatMap((s) => s.usual), textKey);
    const all = distinctBy([...usual, ...spellings.flatMap((s) => s.partlyJoined)], textKey);
    // Partly joined spellings are the least likely, so they are the ones to go when there are too many.
    return typed(word, `Gõ phiên âm của "${word.text}".`, usual.length > MAX_ANSWERS ? usual : all.slice(0, MAX_ANSWERS));
  },
};

/** The same question again, whatever the order and choice of its options. */
const questionKey = (q: Pick<GeneratedQuestion, 'type' | 'prompt' | 'audioText' | 'answers'>) =>
  JSON.stringify([q.type, q.prompt, q.audioText, [...q.answers].sort()]);

/**
 * Builds up to `count` questions. Every word gets a question before any word gets a second one, and the kinds are used
 * evenly. Questions already in `existing` are not made again.
 */
export function generateQuestions(
  source: LessonWord[],
  kinds: QuestionKind[],
  count: number,
  random: () => number = Math.random,
  existing: Pick<GeneratedQuestion, 'type' | 'prompt' | 'audioText' | 'answers'>[] = []
): GeneratedQuiz {
  const words = source.map((word) => ({
    ...word,
    text: cleanText(word.text),
    textAlt: word.textAlt && cleanText(word.textAlt),
    reading: word.reading && cleanText(word.reading),
    meaningVi: cleanText(word.meaningVi),
  }));
  const seen = new Set(existing.map(questionKey));
  const used = new Map(kinds.map((kind) => [kind, 0]));
  const skipped: GeneratedQuiz['skipped'] = [];

  const pool = shuffle(words, random).map((word) => {
    const candidates = new Map<QuestionKind, GeneratedQuestion>();
    for (const kind of shuffle(kinds, random)) {
      const built = BUILDERS[kind](word, words, random);
      if (typeof built !== 'string') {
        candidates.set(kind, built);
        continue;
      }
      const entry = skipped.find((s) => s.kind === kind && s.reason === built);
      if (entry) entry.count++;
      else skipped.push({ kind, reason: built, count: 1 });
    }
    return candidates;
  });

  /** The next new question about a word, of the kind used least so far. */
  const takeFrom = (candidates: Map<QuestionKind, GeneratedQuestion>): GeneratedQuestion | null => {
    while (candidates.size > 0) {
      const kind = [...candidates.keys()].reduce((best, k) => (used.get(k)! < used.get(best)! ? k : best));
      const question = candidates.get(kind)!;
      candidates.delete(kind);
      const key = questionKey(question);
      if (seen.has(key)) continue;
      seen.add(key);
      used.set(kind, used.get(kind)! + 1);
      return question;
    }
    return null;
  };

  const questions: GeneratedQuestion[] = [];
  let madeOne = true;
  while (madeOne && questions.length < count) {
    madeOne = false;
    for (const candidates of pool) {
      if (questions.length >= count) break;
      const question = takeFrom(candidates);
      if (question) {
        questions.push(question);
        madeOne = true;
      }
    }
  }
  return { questions, skipped };
}
