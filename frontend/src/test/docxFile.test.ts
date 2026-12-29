// LỊCH SỬ THAY ĐỔI
// 2026-12-29: ô gộp, dấu xuống dòng bị xóa, chú thích, số quá lớn, mục trùng tên trong file zip
// 2026-12-28: tạo file

import { readFileSync } from 'fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MAX_DOCX_XML_BYTES, readDocx } from '@/lib/docxFile';
import type { Paragraph } from '@/lib/docxFile';
import { openExamFile } from '@/lib/examFile';
import { openOfficeFile } from '@/lib/officeFile';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function docx(body: string, { styles = '', numbering = '' } = {}): Uint8Array {
  return zipSync({
    'word/document.xml': strToU8(
      `<w:document ${W} xmlns:mc="mc" xmlns:m="m" xmlns:wps="wps" xmlns:v="v" xmlns:a="a"><w:body>${body}</w:body></w:document>`
    ),
    'word/styles.xml': strToU8(`<w:styles ${W}>${styles}</w:styles>`),
    'word/numbering.xml': strToU8(`<w:numbering ${W}>${numbering}</w:numbering>`),
  });
}
const read = (body: string, parts?: Parameters<typeof docx>[1]) => readDocx(openOfficeFile(docx(body, parts)));
const run = (text: string, rPr = '') => `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (content: string, pPr = '') => `<w:p><w:pPr>${pPr}</w:pPr>${content}</w:p>`;
const textOf = ({ label, runs }: Paragraph) => (label ? `${label.text}|` : '') + runs.map((r) => r.text).join('');
const texts = (body: string, parts?: Parameters<typeof docx>[1]) => read(body, parts).map(textOf);

const level = (index: number, format: string, text: string, more = '') =>
  `<w:lvl w:ilvl="${index}"><w:start w:val="1"/><w:numFmt w:val="${format}"/>${more}<w:lvlText w:val="${text}"/></w:lvl>`;
const numbered = (text: string, numId: number, ilvl = 0) =>
  p(run(text), `<w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr>`);
const list = (abstractId: number, levels: string) => `<w:abstractNum w:abstractNumId="${abstractId}">${levels}</w:abstractNum>`;
const num = (id: number, abstractId: number, more = '') =>
  `<w:num w:numId="${id}"><w:abstractNumId w:val="${abstractId}"/>${more}</w:num>`;

describe('automatic numbers', () => {
  const exam = list(1, level(0, 'decimal', 'Câu %1:') + level(1, 'upperLetter', '%2.'));

  it('counts each level and starts the deeper one again', () => {
    const body = [numbered('x', 1), numbered('a', 1, 1), numbered('b', 1, 1), numbered('y', 1), numbered('c', 1, 1)].join('');
    expect(texts(body, { numbering: exam + num(1, 1) })).toEqual(['Câu 1:|x', 'A.|a', 'B.|b', 'Câu 2:|y', 'A.|c']);
  });

  it('goes on counting in another list made from the same one, unless that list sets its start', () => {
    const start = '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>';
    const body = [numbered('a', 1), numbered('b', 2), numbered('c', 3), numbered('d', 3)].join('');
    expect(texts(body, { numbering: exam + num(1, 1) + num(2, 1) + num(3, 1, start) })).toEqual([
      'Câu 1:|a', 'Câu 2:|b', 'Câu 1:|c', 'Câu 2:|d',
    ]);
  });

  it('uses a level that is replaced for one list', () => {
    const other = `<w:lvlOverride w:ilvl="0">${level(0, 'upperRoman', '%1)')}</w:lvlOverride>`;
    expect(texts(numbered('a', 1) + numbered('b', 1), { numbering: exam + num(1, 1, other) })).toEqual(['I)|a', 'II)|b']);
  });

  it('does not start again when lvlRestart is 0', () => {
    const numbering = list(1, level(0, 'decimal', '%1.') + level(1, 'decimal', '%2)', '<w:lvlRestart w:val="0"/>')) + num(1, 1);
    const body = [numbered('x', 1), numbered('a', 1, 1), numbered('y', 1), numbered('b', 1, 1)].join('');
    expect(texts(body, { numbering })).toEqual(['1.|x', '1)|a', '2.|y', '2)|b']);
  });

  it('finds the number in the style of the paragraph', () => {
    const styles =
      '<w:style w:type="paragraph" w:styleId="Cau"><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Con"><w:basedOn w:val="Cau"/></w:style>';
    const body = p(run('a'), '<w:pStyle w:val="Cau"/>') + p(run('b'), '<w:pStyle w:val="Con"/>') +
      p(run('c'), '<w:pStyle w:val="Cau"/><w:numPr><w:numId w:val="0"/></w:numPr>');
    expect(texts(body, { numbering: exam + num(1, 1), styles })).toEqual(['Câu 1:|a', 'Câu 2:|b', 'c']);
  });

  it('leaves bullets out and says when it does not know a format', () => {
    const numbering = list(1, level(0, 'bullet', '•')) + num(1, 1) + list(2, level(0, 'chineseCounting', '%1、')) + num(2, 2);
    const [bullet, unknown] = read(numbered('a', 1) + numbered('b', 2), { numbering });
    expect([bullet.label, bullet.notes, unknown.label, unknown.notes]).toEqual([null, [], null, ['numbering']]);
  });
});

describe('text format', () => {
  const styles =
    '<w:style w:type="paragraph" w:default="1" w:styleId="N"/>' +
    '<w:style w:type="paragraph" w:styleId="Dam"><w:rPr><w:b/><w:color w:val="FF0000"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="DamCon"><w:basedOn w:val="Dam"/><w:rPr><w:u w:val="single"/></w:rPr></w:style>' +
    '<w:style w:type="character" w:styleId="Nen"><w:rPr><w:shd w:fill="FFFF00"/></w:rPr></w:style>';
  const only = (body: string) => read(body, { styles })[0].runs[0];

  it('comes from the styles', () => {
    expect(only(p(run('x'), '<w:pStyle w:val="DamCon"/>'))).toMatchObject({ bold: true, underline: true, color: 'FF0000' });
    expect(only(p(run('x', '<w:rStyle w:val="Nen"/>')))).toMatchObject({ bold: false, highlight: 'FFFF00' });
  });

  it('can be switched off again', () => {
    const off = '<w:b w:val="0"/><w:u w:val="none"/><w:color w:val="auto"/>';
    expect(only(p(run('x', off), '<w:pStyle w:val="DamCon"/>'))).toMatchObject({ bold: false, underline: false, color: '' });
  });

  it('does not count black text and white shading', () => {
    expect(only(p(run('x', '<w:color w:val="212529"/><w:shd w:fill="F8F9FA"/><w:highlight w:val="none"/>')))).toMatchObject({
      color: '', highlight: '',
    });
    expect(only(p(run('x', '<w:color w:val="002060"/><w:highlight w:val="yellow"/>')))).toMatchObject({
      color: '002060', highlight: 'yellow',
    });
  });
});

describe('what a paragraph holds', () => {
  it('keeps tabs, line breaks and hyphens', () => {
    const content = '<w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:br/><w:t>well</w:t><w:noBreakHyphen/><w:t>known</w:t></w:r>';
    expect(texts(p(content))).toEqual(['a\tb\nwell-known']);
  });

  it('takes the text of a link without the look of a link', () => {
    const look = '<w:u w:val="single"/><w:color w:val="0000FF"/>';
    const field = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
    const [link, code] = read(
      p(`<w:hyperlink>${run('web', look)}</w:hyperlink>`) +
        p(`${field('begin')}<w:r><w:instrText>HYPERLINK "x"</w:instrText></w:r>${field('separate')}${run('web', look)}${field('end')}${run('u', look)}`)
    );
    expect(link.runs).toEqual([{ text: 'web', underline: false, bold: false, color: '', highlight: '' }]);
    expect(code.runs.map((r) => [r.text, r.underline])).toEqual([['web', false], ['u', true]]);
  });

  it('leaves deleted text out and takes added text', () => {
    const deletedEnd = '<w:rPr><w:del/></w:rPr>';
    expect(
      texts(
        p(`${run('a')}<w:del><w:r><w:delText>b</w:delText></w:r></w:del><w:ins>${run('c')}</w:ins><w:moveFrom>${run('d')}</w:moveFrom>`) +
          p(run('one '), deletedEnd) + p(run('line'))
      )
    ).toEqual(['ac', 'one line']);
  });

  it('reads tables row by row and remembers the cells', () => {
    const cell = (text: string) => `<w:tc>${p(run(text))}</w:tc>`;
    const table = `<w:tbl><w:tr>${cell('1')}${cell('2')}</w:tr><w:tr>${cell('A')}${cell('B')}</w:tr></w:tbl>`;
    expect(read(table).map((x) => [textOf(x), x.cell])).toEqual([
      ['1', { table: 0, row: 0, column: 0 }], ['2', { table: 0, row: 0, column: 1 }],
      ['A', { table: 0, row: 1, column: 0 }], ['B', { table: 0, row: 1, column: 1 }],
    ]);
  });

  it('reads a text box once, though Word writes it twice', () => {
    const box = `<w:txbxContent>${p(run('trong hộp'))}</w:txbxContent>`;
    const shape = `<mc:AlternateContent><mc:Choice><w:drawing><wps:txbx>${box}</wps:txbx></w:drawing></mc:Choice><mc:Fallback><w:pict><v:textbox>${box}</v:textbox></w:pict></mc:Fallback></mc:AlternateContent>`;
    const found = read(p(`${run('ngoài')}<w:r>${shape}</w:r>`));
    expect(found.map(textOf)).toEqual(['ngoài', 'trong hộp']);
    expect(found[0].notes).toEqual([]);
  });

  it.each([
    ['image', '<w:r><w:drawing><a:blip/></w:drawing></w:r>'],
    ['image', '<w:r><w:object/></w:r>'],
    ['formula', '<m:oMath/>'],
    ['symbol', '<w:r><w:sym w:font="Wingdings" w:char="F0FC"/></w:r>'],
    ['hidden', run('B', '<w:vanish/>')],
    ['script', run('2', '<w:vertAlign w:val="superscript"/>')],
    ['ruby', `<w:r><w:ruby><w:rt>${run('nǐ')}</w:rt><w:rubyBase>${run('你')}</w:rubyBase></w:ruby></w:r>`],
  ])('says where there is something it cannot read: %s', (note, content) => {
    expect(read(p(run('x') + content))[0].notes).toEqual([note]);
  });

  it('does not show hidden text', () => {
    expect(texts(p(run('a') + run('B', '<w:vanish/>')))).toEqual(['a']);
  });
});

it('finds the text under another name and in the "Strict" format', async () => {
  const strict = 'http://purl.oclc.org/ooxml';
  const bytes = zipSync({
    '_rels/.rels': strToU8(
      `<Relationships><Relationship Id="a" Type="${strict}/officeDocument/relationships/officeDocument" Target="/word/document2.xml"/></Relationships>`
    ),
    'word/document2.xml': strToU8(
      `<x:document xmlns:x="${strict}/wordprocessingml/main"><x:body><x:p><x:r><x:t>1. a</x:t></x:r></x:p></x:body></x:document>`
    ),
  });
  expect((await openExamFile(bytes)).read().questions.map(({ prompt }) => prompt)).toEqual(['a']);
});

describe('files that cannot be read', () => {
  const fails = async (bytes: Uint8Array, message: RegExp) => expect(openExamFile(bytes)).rejects.toThrow(message);
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);

  it('tells each case apart', async () => {
    await fails(new Uint8Array(), /File này trống/);
    await fails(ole, /đời cũ .*mật khẩu/);
    await fails(strToU8('Câu 1. abc'), /không phải file Word/);
    await fails(docx(p(run('x'))).slice(0, 300), /bị hỏng/);
    await fails(zipSync({ 'word/document.xml': strToU8('<w:document') }), /bị hỏng/);
    await fails(zipSync({ 'ppt/presentation.xml': strToU8('<p/>') }), /không phải file Word/);
    await fails(docx(p(run('Chào các em'))), /Không tìm thấy câu hỏi/);
  });

  it('refuses a file that is too large before it unpacks it', async () => {
    await fails(new Uint8Array(10 * 1024 * 1024 + 1), /tối đa 10 MB/);
    const bomb = zipSync({ 'word/document.xml': new Uint8Array(MAX_DOCX_XML_BYTES + 1) });
    expect(bomb.length).toBeLessThan(100_000);
    await fails(bomb, /quá lớn/);
  });

  it('does not expand entities', async () => {
    await fails(zipSync({ 'word/document.xml': strToU8('<!DOCTYPE x [<!ENTITY a "aa">]><w:document/>') }), /bị hỏng/);
  });
});

describe('sample files', () => {
  const open = async (path: string) => (await openExamFile(new Uint8Array(readFileSync(path)))).read();

  it('reads the sample that authors can download', async () => {
    const exam = await open('public/de-mau.docx');
    expect(exam.questions.map(({ answers }) => answers[0])).toEqual([
      'br[u]ea[/u]d', 'need[u]ed[/u]', 'goes', 'rains', 'in', 'simple', 'at', 'Although', 'become', 'The soil was too dry.',
      'Her grandmother', 'She shared them with her neighbours.', 'have lived', 'carefully',
    ]);
    expect(exam.questions.map(({ passage }) => passage)).toEqual([...Array(6).fill(null), 0, 0, 0, 1, 1, 1, null, null]);
    expect(exam.questions[0].prompt).toMatch(/^Mark the letter .* in pronunciation\.$/);
    expect(exam.questions[5].prompt).toContain('\nThe test was very [u]easy[/u], so');
    expect(exam.questions[6].prompt).toBe('Chọn đáp án đúng cho chỗ trống (7) trong bài đọc.');
    expect(exam.questions[12].answers).toEqual(['have lived', '’ve lived']);
    expect(exam.questions.flatMap(({ issues }) => issues)).toEqual([]);
    expect(exam.passages[1].content).toMatch(/^Lan started[^\n]*\n\nTwo months later/);
    expect([exam.unreadable, exam.notes, exam.problem]).toEqual([[], [], null]);
    expect(exam.unused.map(({ text }) => text)).toContain('Thời gian làm bài: 20 phút');
  });

  it('leaves questions 5 and 6 of the second sample without an answer, and says why', async () => {
    const exam = await open('src/test/files/dap-an-to-do.docx');
    expect(exam.questions.map(({ answers }) => answers)).toEqual([['are'], ['for'], ['How often'], ['better'], [], []]);
    expect(exam.questions[0]).toMatchObject({ answerSource: 'màu chữ', explanation: expect.stringContaining('“are”') });
    expect(exam.questions.map(({ issues }) => issues)).toEqual([
      [], [], [], [], ['Có hơn một lựa chọn được đánh dấu.', 'Chưa có đáp án.'], ['Chưa có đáp án.'],
    ]);
  });
});

describe('merged cells and deleted paragraph ends', () => {
  const tc = (text: string, tcPr = '') => `<w:tc><w:tcPr>${tcPr}</w:tcPr>${p(run(text))}</w:tc>`;
  const tr = (cells: string, trPr = '') => `<w:tr><w:trPr>${trPr}</w:trPr>${cells}</w:tr>`;
  const span = '<w:gridSpan w:val="2"/>';
  const deleted = '<w:rPr><w:del/></w:rPr>';

  it('counts the columns that a cell covers or a row leaves out', () => {
    const body = `<w:tbl>${tr(tc('1', span) + tc('2'))}${tr(tc('b') + tc('c'), '<w:gridBefore w:val="1"/>')}</w:tbl>`;
    expect(read(body).map(({ cell }) => [cell!.row, cell!.column])).toEqual([[0, 0], [0, 2], [1, 1], [1, 2]]);
  });

  it('reads a key table by its real columns, and none with cells merged downwards', () => {
    const exam = ['Câu 1. x', 'A. go B. goes', 'Câu 2. y', 'A. go B. goes', 'ĐÁP ÁN'].map((text) => p(run(text))).join('');
    const key = (rows: string) => openExamFile(docx(`${exam}<w:tbl>${rows}</w:tbl>`)).then((file) => file.read().questions.map((q) => q.answers));
    return Promise.all([
      expect(key(tr(tc('1', span) + tc('2')) + tr(tc('A') + tc('') + tc('B')))).resolves.toEqual([['go'], ['goes']]),
      expect(key(tr(tc('1', '<w:vMerge w:val="restart"/>') + tc('A')) + tr(tc('2') + tc('B')))).resolves.toEqual([[], []]),
    ]);
  });

  it('keeps the text of a last paragraph whose end was deleted', () => {
    expect(texts(p(run('a')) + p(run('b'), deleted))).toEqual(['a', 'b']);
    expect(texts(p(run('a'), deleted) + p(run('b')))).toEqual(['ab']);
    const cells = `<w:tbl>${tr(`<w:tc>${p(run('a'), deleted)}</w:tc>` + tc('b'))}</w:tbl>`;
    expect(read(cells).map((line) => [textOf(line), line.cell?.column])).toEqual([['a', 0], ['b', 1]]);
    expect(read(p(run('x'), deleted) + cells).map((line) => [textOf(line), line.cell?.column])).toEqual([['x', undefined], ['a', 0], ['b', 1]]);
  });

  it('keeps the number of such a paragraph, and the text around a text box', () => {
    const numbering = list(1, level(0, 'decimal', 'Câu %1:')) + num(1, 1);
    const last = p(run('x'), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>${deleted}`);
    expect(texts(last, { numbering })).toEqual(['Câu 1:|x']);
    const box = `<w:r><w:pict><v:textbox><w:txbxContent>${p(run('box'), deleted)}</w:txbxContent></v:textbox></w:pict></w:r>`;
    expect(texts(p(run('a') + box, deleted) + p(run('b')))).toEqual(['box', 'ab']);
  });
});

it.each(['footnoteReference', 'endnoteReference'])('says that a paragraph has a %s', (name) => {
  expect(read(p(run('x') + `<w:r><w:${name} w:id="2"/></w:r>`))[0].notes).toEqual(['footnote']);
});

it.each(['upperRoman', 'upperLetter', 'lowerLetter'])('does not write numbers that are too large: %s', (format) => {
  for (const start of ['5000000', '-60']) {
    const numbering = list(1, level(0, format, '%1.').replace('w:start w:val="1"', `w:start w:val="${start}"`)) + num(1, 1);
    expect(read(numbered('x', 1), { numbering })[0]).toMatchObject({ label: null, notes: ['numbering'] });
  }
});

it('refuses a zip file with two parts of the same name', async () => {
  const bytes = zipSync({ 'word/document.xml': strToU8('<a/>'), 'word/documenX.xml': strToU8('<b/>') });
  // The name stands in front of the part and in the list at the end.
  const text = [...bytes].map((byte) => String.fromCharCode(byte)).join('').replace(/documenX/g, 'document');
  await expect(openExamFile(new Uint8Array([...text].map((char) => char.charCodeAt(0))))).rejects.toThrow(/bị hỏng/);
});
