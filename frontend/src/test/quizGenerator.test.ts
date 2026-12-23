// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm ca từ đồng âm theo dạng chữ, ký hiệu IPA, cách ghép âm tiết
// 2026-12-23: tạo file

import { describe, expect, it } from 'vitest';
import { generateQuestions } from '@/lib/quizGenerator';
import type { GeneratedQuestion, QuestionKind } from '@/lib/quizGenerator';
import type { LessonWord } from '@/types/api';

const ALL: QuestionKind[] = ['chooseMeaning', 'chooseWord', 'listen', 'typeWord', 'typeReading'];
const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);

/** mulberry32 */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const word = (text: string, reading: string | null, meaningVi: string, textAlt: string | null = null): LessonWord => ({
  text,
  textAlt,
  reading,
  meaningVi,
  example: null,
});

/** The rules of UpsertQuizQuestionRequestValidator. */
function expectValid(q: GeneratedQuestion) {
  const clean = (text: string) => text.trim().normalize('NFC');
  expect(q.prompt.trim()).not.toBe('');
  expect(q.prompt.length).toBeLessThanOrEqual(1000);
  expect((q.audioText ?? '').length).toBeLessThanOrEqual(500);
  expect(clean(q.wordText ?? '').length).toBeLessThanOrEqual(200);
  for (const text of [...q.options, ...q.answers]) {
    expect(text.trim()).not.toBe('');
    expect(text.length).toBeLessThanOrEqual(300);
    // The editor keeps one typed answer per line.
    expect(text).not.toContain('\n');
  }
  if (q.type === 'SingleChoice') {
    expect(q.options.length).toBeGreaterThanOrEqual(2);
    expect(q.options.length).toBeLessThanOrEqual(6);
    expect(new Set(q.options.map(clean)).size).toBe(q.options.length);
    expect(q.answers).toHaveLength(1);
    expect(q.options.map(clean)).toContain(clean(q.answers[0]));
  } else {
    expect(q.options).toEqual([]);
    expect(q.answers.length).toBeGreaterThanOrEqual(1);
    expect(q.answers.length).toBeLessThanOrEqual(10);
  }
}

/** Every question of these kinds about `text`, over many seeds. */
function questionsAbout(words: LessonWord[], kind: QuestionKind, text: string) {
  return SEEDS.flatMap((seed) => generateQuestions(words, [kind], 100, seeded(seed)).questions).filter((q) => q.wordText === text);
}
const optionsSeen = (questions: GeneratedQuestion[]) => new Set(questions.flatMap((q) => q.options));

const plain = Array.from({ length: 20 }, (_, i) => word(`字${i}`, `zì ${i}`, `nghĩa ${i}`));

describe('generateQuestions', () => {
  it('only makes valid questions, up to the wanted count, for every seed', () => {
    const tricky = [
      word('行', 'xíng', 'đi; được'),
      word('行', 'háng', 'hàng'),
      word('走', 'zǒu', 'Đi'),
      word('排', 'pái', 'hàng, hàng lối'),
      word('发', 'fā', 'gửi', '發'),
      word('发', 'fà', 'tóc', '髮'),
      word('他', 'tā', 'anh ấy'),
      word('她', 'tā', 'cô ấy'),
      word('好', null, 'tốt'),
      word('a\nb', 'x\ny', 'dòng\nmới'),
      word('x'.repeat(200), 'y '.repeat(100), 'z'.repeat(300)),
    ];
    for (const seed of SEEDS) {
      for (const list of [plain, tricky]) {
        const { questions } = generateQuestions(list, ALL, 30, seeded(seed));
        expect(questions).toHaveLength(30);
        questions.forEach(expectValid);
      }
    }
  });

  it('gives four options, with the answer in every position', () => {
    const questions = questionsAbout(plain, 'chooseMeaning', '字0');
    expect(questions.every((q) => q.options.length === 4 && q.answers[0] === 'nghĩa 0')).toBe(true);
    expect(new Set(questions.map((q) => q.options.indexOf(q.answers[0])))).toEqual(new Set([0, 1, 2, 3]));
  });

  it('never offers another meaning of the same written form', () => {
    const words = [word('行', 'xíng', 'đi'), word('行', 'háng', 'hàng'), word('排', 'pái', 'hàng'), word('走', 'zǒu', 'đi; chạy'), word('好', 'hǎo', 'tốt')];
    expect(optionsSeen(questionsAbout(words, 'chooseMeaning', '行'))).toEqual(new Set(['đi', 'hàng', 'tốt']));
    questionsAbout(words, 'chooseMeaning', '行').forEach((q) => expect(q.options).toHaveLength(2));

    const traditional = [word('发', 'fā', 'gửi', '發'), word('發', 'fā', 'phát'), word('好', 'hǎo', 'tốt')];
    expect(optionsSeen(questionsAbout(traditional, 'chooseMeaning', '发'))).toEqual(new Set(['gửi', 'tốt']));
  });

  it('never offers another word with one of the meanings', () => {
    const words = [word('你好', 'nǐ hǎo', 'xin chào'), word('嗨', 'hāi', 'chào; Xin chào'), word('嗨', 'hēi', 'này'), word('好', 'hǎo', 'tốt')];
    expect(optionsSeen(questionsAbout(words, 'chooseWord', '你好'))).toEqual(new Set(['你好', '好']));
  });

  it('never offers a word that sounds the same, and needs readings to know', () => {
    const words = [word('他', 'tā', 'anh ấy'), word('她', ' TĀ', 'cô ấy'), word('它', null, 'nó'), word('好', 'hǎo', 'tốt')];
    const questions = questionsAbout(words, 'listen', '他');
    expect(optionsSeen(questions)).toEqual(new Set(['他', '好']));
    expect(questions.every((q) => q.audioText === '他' && !q.prompt.includes('他'))).toBe(true);
    expect(questionsAbout(words, 'listen', '它')).toEqual([]);
    expect(generateQuestions(words, ['listen'], 10, seeded(1)).skipped).toEqual([{ kind: 'listen', reason: 'noReading', count: 1 }]);
  });

  it.each([
    ['航', [word('行', 'xíng', 'đi'), word('行', 'háng', 'hàng'), word('航', 'háng', 'thuyền'), word('好', 'hǎo', 'tốt')]],
    ['red', [word('read', '/riːd/', 'đọc'), word('read', '/red/', 'đã đọc'), word('red', '/red/', 'đỏ'), word('good', '/ɡʊd/', 'tốt')]],
  ])('never offers a written form that can also sound like %s', (text, words) => {
    expect(optionsSeen(questionsAbout(words, 'listen', text))).toEqual(new Set([text, words[3].text]));
  });

  it.each([
    ['/red/', 'red'],
    ['[ˈmiː.nɪŋ]', 'miːnɪŋ'],
    ['zhè / zhèi', 'zhèi'],
    ['zhè;zhèi', 'ZHÈ'],
    ["xī'ān", 'xī ān'],
  ])('takes %s and %s for the same sound', (a, b) => {
    const words = [word('A', a, 'một'), word('B', b, 'hai'), word('C', 'khác', 'ba')];
    expect(optionsSeen(questionsAbout(words, 'listen', 'A'))).toEqual(new Set(['A', 'C']));
    expect(optionsSeen(questionsAbout(words, 'listen', 'B'))).toEqual(new Set(['B', 'C']));
  });

  it('does not offer or ask a written form when one of its readings is not known', () => {
    const words = [word('行', 'xíng', 'đi'), word('行', null, 'hàng'), word('航', 'háng', 'thuyền'), word('好', 'hǎo', 'tốt')];
    expect(optionsSeen(questionsAbout(words, 'listen', '航'))).toEqual(new Set(['航', '好']));
    expect(questionsAbout(words, 'listen', '行')).toEqual([]);
  });

  it('still makes listening questions when no word has a reading, without repeated written forms', () => {
    const words = [word('read', null, 'đọc'), word('Read', null, 'đã đọc'), word('book', null, 'sách')];
    expect(generateQuestions(words, ['listen'], 10, seeded(1)).skipped).toEqual([]);
    expect(optionsSeen(questionsAbout(words, 'listen', 'read'))).toEqual(new Set(['read', 'book']));
  });

  it('accepts every word that shares a meaning when typing the word', () => {
    const words = [word('你好', null, 'xin chào', '妳好'), word('嗨', null, 'chào; xin chào'), word('喂', null, 'chào')];
    const answers = (text: string) => questionsAbout(words, 'typeWord', text)[0].answers;
    expect(answers('你好')).toEqual(['你好', '妳好', '嗨']);
    expect(answers('嗨')).toEqual(['嗨', '你好', '妳好', '喂']);
  });

  it('accepts readings with and without spaces, of every word written the same', () => {
    const words = [word('银行', 'yín háng', 'ngân hàng'), word('行', 'xíng', 'đi'), word('行', 'háng', 'hàng')];
    expect(questionsAbout(words, 'typeReading', '银行')[0].answers).toEqual(['yín háng', 'yínháng']);
    expect([...questionsAbout(words, 'typeReading', '行')[0].answers].sort()).toEqual(['háng', 'xíng']);
  });

  const readingAnswers = (...words: LessonWord[]) => generateQuestions(words, ['typeReading'], 1, seeded(1)).questions[0]?.answers.slice().sort();

  it.each([
    ["nǚ'ér", ["nǚ ér", "nǚ'ér", 'nǚér']],
    ['nǚ ér', ["nǚ ér", "nǚ'ér", 'nǚér']],
    ['nǚ’ér', ["nǚ ér", "nǚ'ér", 'nǚér']],
    ['bù kè qi', ['bù kè qi', 'bù kèqi', 'bùkè qi', 'bùkèqi']],
    ['bù hǎo yì si', ['bù hǎo yì si', 'bùhǎoyìsi', 'bùhǎo yì si', 'bù hǎoyì si', 'bù hǎo yìsi', 'bùhǎoyì si', 'bùhǎo yìsi', 'bù hǎoyìsi']],
    ['wǔ gè hàn zì lā', ['wǔ gè hàn zì lā', 'wǔgèhànzìlā']],
    ['/riːd/', ['/riːd/', 'riːd']],
    ['zhè / zhèi', ['zhè', 'zhèi']],
  ])('accepts every way to write the reading %s', (reading, expected) => {
    expect(readingAnswers(word('字', reading, 'nghĩa'))).toEqual([...expected].sort());
  });

  it('drops partly joined readings before it skips a word', () => {
    const readings = (count: number) => Array.from({ length: count }, (_, i) => word('字', `bù kè q${i}`, `nghĩa ${i}`));
    const five = readingAnswers(...readings(5));
    expect(five).toEqual(Array.from({ length: 5 }, (_, i) => [`bù kè q${i}`, `bùkèq${i}`]).flat().sort());
    expect(generateQuestions(readings(6), ['typeReading'], 10, seeded(1)).skipped).toEqual([{ kind: 'typeReading', reason: 'tooManyAnswers', count: 6 }]);
  });

  it('ignores invisible characters when comparing words', () => {
    const words = [word('他', 'tā', 'anh ấy'), word('她', 't\u200Bā\uFEFF', 'cô ấy'), word('好', 'hǎo', 'tốt')];
    expect(optionsSeen(questionsAbout(words, 'listen', '他'))).toEqual(new Set(['他', '好']));
  });

  it('stays quick for a full list', () => {
    const large = Array.from({ length: 200 }, (_, i) => word(`字${i}`, i % 2 ? `zì ${i}` : null, `nghĩa ${i}`));
    const start = performance.now();
    generateQuestions(large, ALL, 100, seeded(1));
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('skips a word with more than ten right answers instead of refusing some of them', () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => word(`w${i}`, null, 'giống'));
    // All ten questions would be the same one.
    expect(generateQuestions(many(10), ['typeWord'], 100, seeded(1)).questions).toHaveLength(1);
    expect(generateQuestions(many(11), ['typeWord'], 100, seeded(1))).toEqual({
      questions: [],
      skipped: [{ kind: 'typeWord', reason: 'tooManyAnswers', count: 11 }],
    });
  });

  it('works with one and two words', () => {
    const one = generateQuestions(plain.slice(0, 1), ALL, 100, seeded(1));
    expect(one.questions.map((q) => q.type)).toEqual(['TypedAnswer', 'TypedAnswer']);
    expect(one.skipped.map((s) => s.reason)).toEqual(['noWrongOption', 'noWrongOption', 'noWrongOption']);

    const two = generateQuestions(plain.slice(0, 2), ALL, 100, seeded(1));
    expect(two.questions).toHaveLength(10);
    two.questions.forEach(expectValid);
    expect(two.questions.filter((q) => q.type === 'SingleChoice').every((q) => q.options.length === 2)).toBe(true);
    expect(generateQuestions([], ALL, 100, seeded(1))).toEqual({ questions: [], skipped: [] });
  });

  it('uses every word before repeating one, and the kinds evenly', () => {
    for (const seed of SEEDS) {
      const { questions } = generateQuestions(plain, ALL, 50, seeded(seed));
      expect(new Set(questions.slice(0, 20).map((q) => q.wordText)).size).toBe(20);
      expect(new Set(questions.slice(20, 40).map((q) => q.wordText)).size).toBe(20);
      const listening = questions.filter((q) => q.audioText).length;
      expect(listening).toBeGreaterThanOrEqual(8);
      expect(listening).toBeLessThanOrEqual(12);
    }
  });

  it('stops at the wanted count and never repeats a question already in the quiz', () => {
    const large = Array.from({ length: 200 }, (_, i) => word(`字${i}`, `zì ${i}`, `nghĩa ${i}`));
    expect(generateQuestions(large, ALL, 100, seeded(1)).questions).toHaveLength(100);

    const first = generateQuestions(plain, ['typeWord'], 15, seeded(1)).questions;
    const second = generateQuestions(plain, ['typeWord'], 15, seeded(2), first).questions;
    expect(second).toHaveLength(5);
    expect(new Set([...first, ...second].map((q) => q.wordText)).size).toBe(20);
  });
});
