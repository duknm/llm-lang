// LỊCH SỬ THAY ĐỔI
// 2026-12-24: thêm test ký tự điều khiển, file CRLF và thừa cột
// 2026-12-24: thêm test gộp nghĩa tiếng Việt và khóa đủ 294 nghĩa
// 2026-12-23: tạo file

// Run from the repo root: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { addMeanings, buildWords, toWord } from './build-hsk-word-list.mjs';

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
const tsv = await readFile(new URL('./hsk3-2026-1.vi.tsv', import.meta.url), 'utf8');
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

const twoWords = [
  { text: '爱', textAlt: '愛', reading: 'ài', extra: { frequency: 1 } },
  { text: '书', textAlt: '書', reading: 'shū', extra: { frequency: 2 } },
];
const meaningFile = (...lines) => ['chữ\tpinyin\tnghĩa', ...lines, ''].join('\n');

test('adds the meanings and keeps every other field, whatever the order of the lines', () => {
  assert.deepEqual(addMeanings(twoWords, meaningFile('书\tshū\tsách', '爱\tài\tyêu')), [
    { ...twoWords[0], meaningVi: 'yêu' },
    { ...twoWords[1], meaningVi: 'sách' },
  ]);
});

test('compares pinyin in NFC but leaves the reading of the word as it is', () => {
  const decomposed = 'ài'.normalize('NFD');
  const [word] = addMeanings([{ ...twoWords[0], reading: decomposed }], meaningFile('爱\tài\tyêu'));
  assert.equal(word.reading, decomposed);

  const [fromDecomposedLine] = addMeanings([twoWords[0]], meaningFile(`爱\t${decomposed}\t${'yêu'.normalize('NFD')}`));
  assert.equal(fromDecomposedLine.reading, 'ài');
  assert.equal(fromDecomposedLine.meaningVi, 'yêu'.normalize('NFC'));
});

const book = '书\tshū\tsách';
for (const [name, lines, expected] of [
  ['a missing word', [book], /爱: no meaning/],
  ['an unknown word', ['爱\tài\tyêu', book, '海\thǎi\tbiển'], /line 4 \(海\): not in the word list/],
  ['a duplicate line', ['爱\tài\tyêu', book, '爱\tài\tthích'], /line 4 \(爱\): duplicate line/],
  ['another pinyin', ['爱\tāi\tyêu', book], /line 2 \(爱\): pinyin is āi, the word list has ài/],
  ['an empty meaning', ['爱\tài\t', book], /line 2 \(爱\): empty meaning/],
  ['a meaning over 80 characters', [`爱\tài\t${'a'.repeat(81)}`, book], /line 2 \(爱\): meaning has 81 characters/],
  ['a missing column', ['爱\tài', book], /line 2 \(爱\): expected 3 columns, found 2/],
  ['an extra column', ['爱\tài\tyêu\tthích', book], /line 2 \(爱\): expected 3 columns, found 4/],
  ['a \\0 in the meaning', ['爱\tài\tyê\0u', book], /line 2 \(爱\): control character/],
  ['a \\0 in the pinyin', ['爱\tà\0i\tyêu', book], /line 2 \(爱\): control character/],
  ['a \\0 in the word', ['爱\0\tài\tyêu', book], /line 2 \(爱\0\): control character/],
  ['a \\r inside the meaning', ['爱\tài\tyêu\rthích', book], /line 2 \(爱\): control character/],
  ['a blank line', ['爱\tài\tyêu', '', book], /line 3 \(\): expected 3 columns, found 1/],
  ['a space before a column', ['爱\t ài\tyêu', book], /line 2 \(爱\): extra spaces/],
  ['a space after a column', ['爱\tài\tyêu ', book], /line 2 \(爱\): extra spaces/],
]) {
  test(`stops on ${name} in the meaning file`, () => {
    assert.throws(() => addMeanings(twoWords, meaningFile(...lines)), expected);
  });
}

test('accepts a meaning of exactly 80 characters', () => {
  const meaning = 'ế'.repeat(80);
  assert.equal(addMeanings([twoWords[0]], meaningFile(`爱\tài\t${meaning}`))[0].meaningVi, meaning);
});

test('accepts a file with CRLF line endings', () => {
  const crlf = meaningFile('爱\tài\tyêu', book).replaceAll('\n', '\r\n');
  assert.deepEqual(addMeanings(twoWords, crlf).map((word) => word.meaningVi), ['yêu', 'sách']);
});

test('stops when the header is missing', () => {
  assert.throws(() => addMeanings([twoWords[1]], `爱\tài\tyêu\n${book}\n`), /line 1: the header/);
});

test('reports every problem at once', () => {
  assert.throws(
    () => addMeanings(twoWords, meaningFile('爱\tāi\t')),
    (error) => /pinyin/.test(error.message) && /empty meaning/.test(error.message) && /书: no meaning/.test(error.message)
  );
});

test('generated file: all 294 meanings match hsk3-2026-1.vi.tsv', () => {
  // Fails when the TSV was edited but the script was not run again.
  assert.equal(data.words.filter((word) => word.meaningVi).length, 294);
  assert.deepEqual(addMeanings(data.words, tsv), data.words);
});
