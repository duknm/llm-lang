// LỊCH SỬ THAY ĐỔI
// 2026-12-29: readWordRows nhận thẳng các ô
// 2026-12-26: thêm ca tiêu đề chép theo nhãn cột có tên dạng chữ
// 2026-12-23: thêm ca chọn cách đọc, ngoặc kép không bọc cả ô, tên cột mới, ký tự ẩn
// 2026-12-23: tạo file

import { describe, expect, it } from 'vitest';
import { decodeCsv, parseWords, readWordRows, SAMPLE_CSV, skipRepeated } from '@/lib/wordCsv';
import type { LessonWord } from '@/types/api';

const word = (text: string, reading: string | null, meaningVi: string, example: string | null = null, textAlt: string | null = null): LessonWord => ({
  text,
  textAlt,
  reading,
  meaningVi,
  example,
});
const wordsOf = (csv: string) => parseWords(csv).rows.map((row) => row.word);
const utf8 = (text: string) => new TextEncoder().encode(text);

describe('parseWords', () => {
  it.each([
    ['comma', '你好,nǐ hǎo,xin chào,你好吗?,妳好'],
    ['semicolon', '你好;nǐ hǎo;xin chào;你好吗?;妳好'],
    ['tab', '你好\tnǐ hǎo\txin chào\t你好吗?\t妳好'],
  ])('reads columns in the default order, separated by %s', (_, csv) => {
    expect(wordsOf(csv)).toEqual([word('你好', 'nǐ hǎo', 'xin chào', '你好吗?', '妳好')]);
  });

  it('is not misled by other separators inside a meaning', () => {
    expect(wordsOf('吃;chī;ăn, dùng, xơi, chén')).toEqual([word('吃', 'chī', 'ăn, dùng, xơi, chén')]);
    expect(wordsOf('学,xué,học; học tập; noi theo; bắt chước')).toEqual([word('学', 'xué', 'học; học tập; noi theo; bắt chước')]);
    expect(wordsOf('hello, you\t\tchào; này, bạn')).toEqual([word('hello, you', null, 'chào; này, bạn')]);
  });

  it('reads quoted cells with separators, quotes and line breaks, and keeps counting lines', () => {
    const csv = '说,shuō,"nói, ""kể""","dòng 1\r\ndòng 2"\r\n\r\n好,,tốt\n,,thiếu từ';
    expect(parseWords(csv)).toMatchObject({
      rows: [
        { line: 1, word: word('说', 'shuō', 'nói, "kể"', 'dòng 1 dòng 2') },
        { line: 4, word: word('好', null, 'tốt') },
      ],
      errors: [{ line: 5, message: 'Thiếu từ.' }],
    });
  });

  it('keeps a quote inside an unquoted cell', () => {
    expect(wordsOf('nail\t\tđinh 5" dài\nscrew\t\tvít')).toEqual([word('nail', null, 'đinh 5" dài'), word('screw', null, 'vít')]);
  });

  it('reports a quote that is never closed at the line where it opens', () => {
    expect(parseWords('a,,b\nc,,"d\ne,,f')).toMatchObject({
      rows: [{ line: 1, word: word('a', null, 'b') }],
      errors: [{ line: 2, message: 'Dấu ngoặc kép mở ở dòng này không được đóng.' }],
    });
  });

  it.each([
    ['Vietnamese', 'NGHĨA;Ghi chú;Từ;Phồn thể;Phiên âm;Ví dụ'],
    ['English', 'Meaning;Notes;WORD;Traditional;Pinyin;Example'],
  ])('finds columns by %s header names', (_, header) => {
    expect(wordsOf(`${header}\nhọc;x;学;學;xué;我学`)).toEqual([word('学', 'xué', 'học', '我学', '學')]);
  });

  it('finds columns by the labels shown for a language with two written forms', () => {
    expect(wordsOf('Từ (Giản thể),Phiên âm,Nghĩa,Ví dụ,Phồn thể\n学,xué,học,我学,學')).toEqual([word('学', 'xué', 'học', '我学', '學')]);
  });

  it('does not take a word that looks like a column name for a header', () => {
    expect(wordsOf('word,wɜːd,từ\nexample,,ví dụ')).toEqual([word('word', 'wɜːd', 'từ'), word('example', null, 'ví dụ')]);
  });

  it('names the columns a header lacks', () => {
    expect(parseWords('từ,phiên âm\n学,xué').errors).toEqual([{ line: 1, message: 'Dòng tiêu đề thiếu cột "nghĩa".' }]);
    expect(parseWords('từ\n学').errors).toEqual([{ line: 1, message: 'Dòng tiêu đề thiếu cột "nghĩa".' }]);
  });

  it('reports rows with missing columns, long texts and characters Excel already lost', () => {
    expect(parseWords(`学,xué\n??,,học\n${'a'.repeat(201)},,b\nc,,${'d'.repeat(301)}\nok,,được`)).toMatchObject({
      rows: [{ line: 5, word: word('ok', null, 'được') }],
      errors: [
        { line: 1, message: 'Thiếu nghĩa.' },
        { line: 2, message: 'Chữ đã bị hỏng thành dấu "?". Hãy lưu lại file dạng "CSV UTF-8".' },
        { line: 3, message: 'Cột từ dài quá 200 ký tự.' },
        { line: 4, message: 'Cột nghĩa dài quá 300 ký tự.' },
      ],
    });
  });

  it('trims, composes, and drops a second form equal to the first', () => {
    expect(wordsOf(' 你 , ni\u030C ,  bạn  , , 你')).toEqual([word('你', 'nǐ', 'bạn')]);
  });

  it('finds nothing in blank text', () => {
    expect(parseWords('')).toMatchObject({ rows: [], errors: [] });
    expect(parseWords(' \r\n,,\n')).toMatchObject({ rows: [], errors: [] });
  });

  it('lets the author correct the delimiter', () => {
    const csv = 'hi; hey,haɪ,xin chào; chào bạn';
    expect(parseWords(csv).delimiter).toBe(';');
    expect(parseWords(csv, { delimiter: ',' })).toEqual({
      rows: [{ line: 1, word: word('hi; hey', 'haɪ', 'xin chào; chào bạn') }],
      errors: [],
      delimiter: ',',
      hasHeader: false,
    });
    expect(parseWords('a,b\tc,d', { delimiter: ',' }).rows[0].word).toEqual(word('a', 'b c', 'd'));
  });

  it.each([
    ['term,/tɜːm/,nghĩa', word('term', '/tɜːm/', 'nghĩa')],
    ['meaning,/ˈmiː.nɪŋ/,từ', word('meaning', '/ˈmiː.nɪŋ/', 'từ')],
  ])('reads the first row %s as a word when the author says it is no header', (first, expected) => {
    const csv = `${first}\nbook,/bʊk/,sách`;
    expect(parseWords(csv).hasHeader).toBe(true);
    expect(parseWords(csv, { hasHeader: false }).rows).toEqual([
      { line: 1, word: expected },
      { line: 2, word: word('book', '/bʊk/', 'sách') },
    ]);
  });

  it('leaves out a header with unknown names and uses the default order', () => {
    const csv = 'A,B,C\n学,xué,học';
    expect(parseWords(csv).rows).toHaveLength(2);
    expect(parseWords(csv, { hasHeader: true })).toMatchObject({ rows: [{ line: 2, word: word('学', 'xué', 'học') }], errors: [], hasHeader: true });
    // One known name is not enough to know the order.
    expect(parseWords('Từ,B,C\n学,xué,học', { hasHeader: true }).rows).toEqual([{ line: 2, word: word('学', 'xué', 'học') }]);
    expect(parseWords('nghĩa,từ\nhọc,学', { hasHeader: true }).rows).toEqual([{ line: 2, word: word('学', null, 'học') }]);
  });

  it.each(['chữ Hán', 'Hán tự', 'Tiếng Trung', 'Từ\u200B'])('knows the column name %s for the word', (name) => {
    expect(wordsOf(`nghĩa,${name}\nhọc,学`)).toEqual([word('学', null, 'học')]);
  });

  it.each(['tiếng Việt', 'Ý nghĩa', 'dịch nghĩa'])('knows the column name %s for the meaning', (name) => {
    expect(wordsOf(`${name},từ\nhọc,学`)).toEqual([word('学', null, 'học')]);
  });

  it('keeps quotes that do not wrap the whole cell', () => {
    expect(wordsOf('你好\tnǐ hǎo\t"xin chào" (lịch sự)\n好\t\t"tốt" hoặc "hay"\n学\t\thọc')).toEqual([
      word('你好', 'nǐ hǎo', '"xin chào" (lịch sự)'),
      word('好', null, '"tốt" hoặc "hay"'),
      word('学', null, 'học'),
    ]);
    // The quote closes on the next row, before more text: it wraps nothing.
    expect(wordsOf('a\t\t"b\nc\t\td" e')).toEqual([word('a', null, '"b'), word('c', null, 'd" e')]);
    expect(wordsOf('a, "b" , "c, d"  \ne,,"f" ')).toEqual([word('a', 'b', 'c, d'), word('e', null, 'f')]);
  });

  it('drops invisible characters copied from web pages, but not the joiners some languages need', () => {
    expect(wordsOf('\u200B你\u2060好\uFEFF,\u200B,xin\u200B chào')).toEqual([word('你好', null, 'xin chào')]);
    expect(wordsOf('نمی\u200Cخواهم,,क\u094D\u200Dष')).toEqual([word('نمی\u200Cخواهم', null, 'क\u094D\u200Dष')]);
  });
});

describe('decodeCsv', () => {
  it('drops the BOM and reads the sample file', () => {
    const text = decodeCsv(utf8(SAMPLE_CSV))!;
    expect(text.startsWith('từ')).toBe(true);
    expect(parseWords(text).errors).toEqual([]);
    expect(wordsOf(text)).toHaveLength(3);
    expect(wordsOf(SAMPLE_CSV)).toEqual(wordsOf(text));
  });

  it('refuses files that are not UTF-8', () => {
    // "xin chào" in Windows-1252, "你好" in GBK, "a,b" in UTF-16, and a file with a character lost earlier.
    expect(decodeCsv(new Uint8Array([0x78, 0x69, 0x6e, 0x20, 0x63, 0x68, 0xe0, 0x6f]))).toBeNull();
    expect(decodeCsv(new Uint8Array([0xc4, 0xe3, 0xba, 0xc3]))).toBeNull();
    expect(decodeCsv(new Uint8Array([0xff, 0xfe, 0x61, 0, 0x2c, 0, 0x62, 0]))).toBeNull();
    expect(decodeCsv(new Uint8Array([0x61, 0, 0x2c, 0, 0x62, 0]))).toBeNull();
    expect(decodeCsv(utf8('a\uFFFD,b'))).toBeNull();
  });
});

describe('readWordRows', () => {
  it('takes cells as they are, with quotes and delimiters in them', () => {
    const { rows, errors, hasHeader } = readWordRows([
      { line: 3, cells: ['Nghĩa', 'Từ'] },
      { line: 7, cells: ['xin chào, "bạn"; 5" nail', ' hi '] },
    ]);
    expect([errors, hasHeader]).toEqual([[], true]);
    expect(rows).toEqual([{ line: 7, word: word('hi', null, 'xin chào, "bạn"; 5" nail') }]);
  });
});

describe('skipRepeated', () => {
  it('skips rows already in the table or earlier in the file, by text, reading and meaning', () => {
    const { rows } = parseWords('行,xíng,đi\n行,háng,hàng\n行,háng,hàng,ví dụ khác\n好,,tốt');
    const existing = [word('行', 'xíng', 'đi', 'khác')];
    expect(skipRepeated(rows, existing)).toEqual({ words: [word('行', 'háng', 'hàng'), word('好', null, 'tốt')], repeatedLines: [1, 3] });
    expect(skipRepeated(rows, []).repeatedLines).toEqual([3]);
  });
});
