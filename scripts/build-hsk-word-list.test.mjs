// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

// Run from the repo root: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildWords, toWord } from './build-hsk-word-list.mjs';

const form = (traditional, pinyin, ...meanings) => ({
  traditional,
  transcriptions: { pinyin },
  meanings,
  classifiers: [],
});
const entry = (simplified, forms, overrides = {}) => ({
  simplified,
  level: ['newest-1'],
  frequency: 1,
  pos: ['n'],
  forms,
  ...overrides,
});

const data = JSON.parse(
  await readFile(new URL('../backend/src/Infrastructure/Persistence/ReferenceData/hsk3-2026-1.json', import.meta.url), 'utf8')
);
const byText = new Map(data.words.map((word) => [word.text, word]));

test('textAlt is null when the traditional form equals the simplified one', () => {
  assert.equal(toWord(entry('人', [form('人', 'rén', 'person')])).textAlt, null);
  assert.equal(toWord(entry('爱', [form('愛', 'ài', 'to love')])).textAlt, '愛');
});

test('drops surnames, variants and cross-references when another form is left', () => {
  const word = toWord(
    entry('钱', [form('錢', 'Qián', 'surname Qian'), form('銭', 'qián', 'variant of 錢'), form('錢', 'qiǎn', 'used in 錢錢'), form('錢', 'qián', 'money')])
  );
  assert.equal(word.reading, 'qián');
  assert.deepEqual(word.extra.meaningsEn, ['money']);
});

test('keeps a proper name that has no other form', () => {
  assert.equal(toWord(entry('中国', [form('中國', 'Zhōng guó', 'China')])).reading, 'Zhōng guó');
});

test('stops on an ambiguous entry that has no chosen reading', () => {
  const ambiguous = entry('长', [form('長', 'cháng', 'long'), form('長', 'zhǎng', 'to grow')]);
  assert.throws(() => toWord(ambiguous), /长: ambiguous/);
  assert.equal(toWord(ambiguous, { 长: ['長', 'cháng'] }).reading, 'cháng');
});

test('stops when a chosen reading is not in the source', () => {
  assert.throws(() => toWord(entry('长', [form('長', 'cháng', 'long')]), { 长: ['長', 'zhǎng'] }), /no form/);
});

test('keeps only the requested level, most frequent first', () => {
  const words = buildWords([
    entry('书', [form('書', 'shū', 'book')], { frequency: 9 }),
    entry('人', [form('人', 'rén', 'person')], { frequency: 2 }),
    entry('海', [form('海', 'hǎi', 'sea')], { level: ['newest-3'] }),
  ]);
  assert.deepEqual(words.map((word) => word.text), ['人', '书']);
});

test('generated file: 294 unique words, no textAlt equal to text', () => {
  assert.equal(data.words.length, 294);
  assert.equal(byText.size, 294);
  assert.deepEqual(data.words.filter((word) => word.textAlt === word.text), []);
  for (const text of ['你', '年', '玩', '回']) assert.equal(byText.get(text).textAlt, null, text);
});

test('generated file: 哪里, 那里 and 这里 all end in lǐ', () => {
  assert.deepEqual(['哪里', '那里', '这里'].map((text) => byText.get(text).reading), ['nǎ lǐ', 'nà lǐ', 'zhè lǐ']);
  assert.deepEqual([byText.get('只').textAlt, byText.get('只').reading], ['隻', 'zhī']);
});
