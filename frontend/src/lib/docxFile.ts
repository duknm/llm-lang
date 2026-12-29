// LỊCH SỬ THAY ĐỔI
// 2026-12-29: đếm cột của ô gộp, giữ chữ của đoạn cuối có dấu xuống dòng bị xóa, báo chú thích, chặn số tự động quá lớn
// 2026-12-28: tạo file

import { OfficeFileError, parseXml } from '@/lib/officeFile';
import type { OfficeFile } from '@/lib/officeFile';

/**
 * Of the XML that goes through DOMParser: the tree takes many times the memory of the file, and a frozen tab loses the
 * draft.
 */
export const MAX_DOCX_XML_BYTES = 10 * 1024 * 1024;

export interface TextStyle {
  underline: boolean;
  bold: boolean;
  /** '' for black and automatic. */
  color: string;
  /** Highlight or shading, '' for none and white. */
  highlight: string;
}

export interface Run extends TextStyle {
  text: string;
}

/** Something in a paragraph that cannot be read as text. */
export type ParagraphNote = 'image' | 'formula' | 'symbol' | 'hidden' | 'script' | 'ruby' | 'numbering' | 'embedded' | 'footnote';

export interface Paragraph {
  /** The automatic number as Word shows it, e.g. "Câu 1:". It is not part of `runs`. */
  label: Run | null;
  /** Tabs are "\t", line breaks inside the paragraph are "\n". */
  runs: Run[];
  /** `isTall`: merged with cells below it. */
  cell: { table: number; row: number; column: number; isTall?: boolean } | null;
  notes: ParagraphNote[];
}

/** Undefined: not set here, look further up. */
interface RunProps {
  underline?: boolean;
  bold?: boolean;
  color?: string;
  highlight?: string;
  shading?: string;
  isHidden?: boolean;
  isRaised?: boolean;
}

interface NumberRef {
  numId?: string;
  level?: number;
}

interface Style {
  basedOn: string | null;
  isLink: boolean;
  run: RunProps;
  number: NumberRef;
}

interface Level {
  start: number;
  format: string;
  text: string;
  /** Value of lvlRestart; null when it restarts after every higher level. */
  restart: number | null;
  isLegal: boolean;
  /** The paragraph style that carries this level. */
  style: string | null;
  run: RunProps;
}

interface NumberingList {
  abstractId: string;
  starts: Map<number, number>;
  levels: Map<number, Level>;
}

// Names are compared without their namespace: "Strict" files use other ones.
const children = (parent: Element | null | undefined, name?: string) =>
  [...(parent?.children ?? [])].filter((element) => !name || element.localName === name);
const child = (parent: Element | null | undefined, name: string) => children(parent, name)[0] ?? null;
const attribute = (element: Element | null | undefined, name: string) =>
  [...(element?.attributes ?? [])].find((a) => a.localName === name)?.value ?? null;
const valueOf = (parent: Element | null | undefined, name: string) => attribute(child(parent, name), 'val');

const isOff = (value: string | null) => value !== null && /^(0|false|off|none)$/i.test(value);

/** A colour that stands out, otherwise ''. Text pasted from web pages is often "almost" black on "almost" white. */
function standingOut(hex: string | null, isPlain: (channel: number) => boolean): string {
  if (!hex || hex === 'auto') return '';
  const channels = /^[0-9a-f]{6}$/i.test(hex) ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null;
  return channels?.every(isPlain) ? '' : hex.toUpperCase();
}
const readShading = (shd: Element) => standingOut(attribute(shd, 'fill'), (channel) => channel >= 0xf0);

function readRunProps(rPr: Element | null): RunProps {
  const props: RunProps = {};
  for (const element of children(rPr)) {
    const value = attribute(element, 'val');
    if (element.localName === 'b') props.bold = !isOff(value);
    else if (element.localName === 'u') props.underline = value !== null && !isOff(value);
    else if (element.localName === 'color') props.color = standingOut(value, (channel) => channel <= 0x40);
    else if (element.localName === 'highlight') props.highlight = !value || /^(none|white)$/.test(value) ? '' : value;
    else if (element.localName === 'shd') props.shading = readShading(element);
    else if (element.localName === 'vanish') props.isHidden = !isOff(value);
    else if (element.localName === 'vertAlign') props.isRaised = value === 'superscript' || value === 'subscript';
  }
  return props;
}

function readNumberRef(pPr: Element | null): NumberRef {
  const numPr = child(pPr, 'numPr');
  const level = valueOf(numPr, 'ilvl');
  return { numId: valueOf(numPr, 'numId') ?? undefined, level: level === null ? undefined : Number(level) };
}

const toText = (text: string, props: RunProps): Run => ({
  text,
  underline: props.underline ?? false,
  bold: props.bold ?? false,
  color: props.color ?? '',
  highlight: props.highlight || props.shading || '',
});

class Styles {
  private readonly styles = new Map<string, Style>();
  private readonly defaults: RunProps;
  private defaultParagraph: string | null = null;

  constructor(root: Element | null) {
    this.defaults = readRunProps(child(child(child(root, 'docDefaults'), 'rPrDefault'), 'rPr'));
    for (const element of children(root, 'style')) {
      const id = attribute(element, 'styleId') ?? '';
      this.styles.set(id, {
        basedOn: valueOf(element, 'basedOn'),
        isLink: /hyperlink/i.test(`${id} ${valueOf(element, 'name')}`),
        run: readRunProps(child(element, 'rPr')),
        number: readNumberRef(child(element, 'pPr')),
      });
      const isDefault = attribute(element, 'default');
      if (attribute(element, 'type') === 'paragraph' && isDefault && !isOff(isDefault)) this.defaultParagraph = id;
    }
  }

  /** The style and those it is based on, the most basic one first. */
  private chain(id: string | null): Style[] {
    const found: Style[] = [];
    for (let style = this.styles.get(id ?? ''); style && !found.includes(style); style = this.styles.get(style.basedOn ?? '')) {
      found.unshift(style);
    }
    return found;
  }

  paragraph(id: string | null): RunProps {
    return Object.assign({}, this.defaults, ...this.chain(id ?? this.defaultParagraph).map((style) => style.run));
  }

  /** What a link looks like says nothing about the text. */
  character(id: string | null): RunProps {
    return Object.assign({}, ...this.chain(id).map((style) => (style.isLink ? {} : style.run)));
  }

  number(id: string | null): NumberRef {
    const refs = this.chain(id ?? this.defaultParagraph).map((style) => style.number);
    return {
      numId: refs.filter((ref) => ref.numId !== undefined).pop()?.numId,
      level: refs.filter((ref) => ref.level !== undefined).pop()?.level,
    };
  }
}

/** Null for numbers that no exam has: a file made to do harm could ask for a very long text. */
function toLetters(value: number): string | null {
  if (value < 0 || value > 780) return null;
  // Word goes on with AA, BB, not AA, AB.
  return String.fromCharCode(65 + ((value - 1) % 26)).repeat(Math.ceil(value / 26));
}

function toRoman(value: number): string | null {
  if (value < 0 || value > 3999) return null;
  const digits: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rest = value;
  let roman = '';
  for (const [size, digit] of digits) {
    while (rest >= size) {
      roman += digit;
      rest -= size;
    }
  }
  return roman;
}

const NUMBER_FORMATS: Record<string, (value: number) => string | null> = {
  decimal: String,
  decimalZero: (value) => String(value).padStart(2, '0'),
  upperLetter: toLetters,
  lowerLetter: (value) => toLetters(value)?.toLowerCase() ?? null,
  upperRoman: toRoman,
  lowerRoman: (value) => toRoman(value)?.toLowerCase() ?? null,
  none: () => '',
};

class Numbering {
  private readonly lists = new Map<string, NumberingList>();
  /** Of each abstract list, shared by every list made from it. */
  private readonly counters = new Map<string, (number | undefined)[]>();
  private readonly usedStarts = new Set<string>();

  constructor(root: Element | null, styles: Styles) {
    const abstracts = new Map(children(root, 'abstractNum').map((element) => [attribute(element, 'abstractNumId'), element]));
    const numbers = new Map(children(root, 'num').map((element) => [attribute(element, 'numId'), element]));
    for (const [numId, element] of numbers) {
      let abstractId = valueOf(element, 'abstractNumId');
      // A list style: the levels are in the list that the style uses.
      const link = valueOf(abstracts.get(abstractId), 'numStyleLink');
      if (link) abstractId = valueOf(numbers.get(styles.number(link).numId ?? null), 'abstractNumId') ?? abstractId;
      const list: NumberingList = { abstractId: abstractId ?? '', starts: new Map(), levels: new Map() };
      for (const level of children(abstracts.get(abstractId), 'lvl')) this.addLevel(list, level);
      for (const override of children(element, 'lvlOverride')) {
        const level = child(override, 'lvl');
        if (level) this.addLevel(list, level);
        const start = valueOf(override, 'startOverride');
        if (start !== null) list.starts.set(Number(attribute(override, 'ilvl')), Number(start));
      }
      this.lists.set(numId ?? '', list);
    }
  }

  private addLevel(list: NumberingList, element: Element) {
    const restart = valueOf(element, 'lvlRestart');
    list.levels.set(Number(attribute(element, 'ilvl')), {
      start: Number(valueOf(element, 'start') ?? 0),
      // Newer formats are wrapped in AlternateContent.
      format: valueOf(element, 'numFmt') ?? (child(element, 'AlternateContent') ? 'unknown' : 'decimal'),
      text: valueOf(element, 'lvlText') ?? '',
      restart: restart === null ? null : Number(restart),
      isLegal: child(element, 'isLgl') !== null && !isOff(valueOf(element, 'isLgl')),
      style: valueOf(element, 'pStyle'),
      run: readRunProps(child(element, 'rPr')),
    });
  }

  /** Counts this paragraph. Null when it has no number, 'unknown' when Word shows one that is not understood here. */
  next(ref: NumberRef, styleId: string | null): { text: string; run: RunProps } | 'unknown' | null {
    const list = ref.numId && ref.numId !== '0' ? this.lists.get(ref.numId) : undefined;
    if (!list) return null;
    const styleLevel = [...list.levels].find(([, level]) => styleId !== null && level.style === styleId)?.[0];
    const index = ref.level ?? styleLevel ?? 0;
    const level = list.levels.get(index);
    if (!level) return null;

    const counts = this.counters.get(list.abstractId) ?? [];
    this.counters.set(list.abstractId, counts);
    const startKey = `${ref.numId}/${index}`;
    const newStart = this.usedStarts.has(startKey) ? undefined : list.starts.get(index);
    this.usedStarts.add(startKey);
    const count = counts[index];
    counts[index] = newStart ?? (count === undefined ? level.start : count + 1);
    for (const [deeper, { restart }] of list.levels) {
      if (deeper > index && (restart === null || index < restart)) counts[deeper] = undefined;
    }

    if (level.format === 'bullet') return null;
    let isUnknown = false;
    const text = level.text.replace(/%(\d)/g, (_, digit) => {
      const part = Number(digit) - 1;
      const { format, start } = list.levels.get(part) ?? level;
      const shown = NUMBER_FORMATS[level.isLegal && part < index ? 'decimal' : format]?.(counts[part] ?? start) ?? null;
      if (shown === null) isUnknown = true;
      return shown ?? '';
    });
    if (isUnknown) return 'unknown';
    return text.trim() ? { text, run: level.run } : null;
  }
}

const isDeleted = (properties: Element | null) => child(properties, 'del') !== null || child(properties, 'moveFrom') !== null;

/** Word allows 63 columns. */
const countOf = (element: Element | null, name: string, usual: number) => Math.min(Math.max(Number(valueOf(element, name) ?? usual) || usual, 0), 63);

/** Word writes some things twice, for new and for old versions. */
const oneVersion = (alternate: Element) => child(alternate, 'Choice') ?? child(alternate, 'Fallback');

class Reader {
  readonly paragraphs: Paragraph[] = [];
  private tables = 0;
  /** A paragraph whose end was deleted: its text continues in the next one. `close`: there is none, it ends here. */
  private carried: (Pick<Paragraph, 'runs' | 'notes'> & { close: () => void }) | null = null;

  constructor(
    private readonly styles: Styles,
    private readonly numbering: Numbering
  ) {}

  /** Reads what has its own end: the document, a cell or a text box. */
  readPart(parent: Element | null, cell: Paragraph['cell'], shading = '') {
    this.readBlocks(parent, cell, shading);
    this.carried?.close();
  }

  private readBlocks(parent: Element | null, cell: Paragraph['cell'], shading: string) {
    for (const element of children(parent)) {
      switch (element.localName) {
        case 'p':
          this.readParagraph(element, cell, shading);
          break;
        case 'tbl':
          this.carried?.close();
          this.readTable(element, cell, shading);
          break;
        case 'altChunk':
          this.paragraphs.push({ label: null, runs: [], cell, notes: ['embedded'] });
          break;
        case 'AlternateContent':
          this.readBlocks(oneVersion(element), cell, shading);
          break;
        case 'sdt':
        case 'sdtContent':
        case 'customXml':
        case 'ins':
        case 'moveTo':
          this.readBlocks(element, cell, shading);
      }
    }
  }

  private readTable(table: Element, outer: Paragraph['cell'], outerShading: string) {
    const id = this.tables++;
    let row = 0;
    const readRows = (parent: Element) => {
      for (const element of children(parent)) {
        if (element.localName !== 'tr') {
          if (/^(sdt|sdtContent|customXml|ins|moveTo)$/.test(element.localName)) readRows(element);
          continue;
        }
        if (isDeleted(child(element, 'trPr'))) continue;
        let column = countOf(child(element, 'trPr'), 'gridBefore', 0);
        const readCells = (rowPart: Element) => {
          for (const part of children(rowPart)) {
            if (part.localName === 'tc') {
              const tcPr = child(part, 'tcPr');
              const shd = child(tcPr, 'shd');
              const own = { table: id, row, column, ...(child(tcPr, 'vMerge') && { isTall: true }) };
              // A table inside a table counts as text of the outer cell.
              this.readPart(part, outer ?? own, (shd && readShading(shd)) || outerShading);
              column += countOf(tcPr, 'gridSpan', 1);
            } else if (/^(sdt|sdtContent|customXml)$/.test(part.localName)) readCells(part);
          }
        };
        readCells(element);
        row++;
      }
    };
    readRows(table);
  }

  private readParagraph(element: Element, cell: Paragraph['cell'], cellShading: string) {
    const pPr = child(element, 'pPr');
    const mark = child(pPr, 'rPr');
    const styleId = valueOf(pPr, 'pStyle');
    const shd = child(pPr, 'shd');
    const base: RunProps = { ...this.styles.paragraph(styleId) };
    const background = (shd && readShading(shd)) || cellShading;
    if (background) base.shading ||= background;

    const runs: Run[] = [];
    const notes = new Set<ParagraphNote>();
    const boxes: Element[] = [];
    this.readInline(element, { base, runs, notes, boxes, isLink: false, field: null });

    const before = this.carried;
    const allRuns = [...(before?.runs ?? []), ...runs];
    const close = () => {
      const direct = readNumberRef(pPr);
      const inherited = this.styles.number(styleId);
      const number = this.numbering.next(
        { numId: direct.numId ?? inherited.numId, level: direct.level ?? (direct.numId ? undefined : inherited.level) },
        styleId
      );
      if (number === 'unknown') notes.add('numbering');
      const label = number && number !== 'unknown' ? toText(number.text, { ...base, ...readRunProps(mark), ...number.run }) : null;
      this.paragraphs.push({
        label,
        runs: allRuns,
        cell,
        notes: [...new Set([...(before?.notes ?? []), ...notes])],
      });
      this.carried = null;
    };
    if (isDeleted(mark)) this.carried = { runs: allRuns, notes: [...(before?.notes ?? []), ...notes], close };
    else close();
    if (boxes.length === 0) return;
    const open = this.carried;
    this.carried = null;
    for (const box of boxes) this.readPart(box, cell, cellShading);
    this.carried = open;
  }

  private readInline(parent: Element, context: InlineContext) {
    for (const element of children(parent)) {
      switch (element.localName) {
        case 'r':
          this.readRun(element, context);
          break;
        case 'hyperlink':
          this.readInline(element, { ...context, isLink: true });
          break;
        case 'oMath':
        case 'oMathPara':
          context.notes.add('formula');
          break;
        case 'AlternateContent': {
          const version = oneVersion(element);
          if (version) this.readInline(version, context);
          break;
        }
        case 'ins':
        case 'moveTo':
        case 'smartTag':
        case 'sdt':
        case 'sdtContent':
        case 'customXml':
        case 'fldSimple':
        case 'bdo':
        case 'dir':
          this.readInline(element, context);
      }
    }
  }

  private readRun(run: Element, context: InlineContext) {
    const { runs, notes } = context;
    const rPr = child(run, 'rPr');
    const props = { ...context.base, ...this.styles.character(valueOf(rPr, 'rStyle')), ...readRunProps(rPr) };
    const add = (text: string) => {
      if (props.isHidden) {
        if (text.trim()) notes.add('hidden');
        return;
      }
      if (props.isRaised && text.trim()) notes.add('script');
      const isLink = context.isLink || (context.field?.isLink && context.field.isResult);
      runs.push(toText(text.normalize('NFC'), isLink ? { ...props, underline: false, color: '' } : props));
    };
    const read = (parent: Element) => {
      for (const element of children(parent)) {
        switch (element.localName) {
          case 't':
            add(element.textContent ?? '');
            break;
          case 'tab':
          case 'ptab':
            add('\t');
            break;
          case 'br':
          case 'cr':
            add('\n');
            break;
          case 'noBreakHyphen':
            add('-');
            break;
          case 'sym':
            notes.add('symbol');
            break;
          case 'footnoteReference':
          case 'endnoteReference':
            notes.add('footnote');
            break;
          case 'ruby':
            notes.add('ruby');
            for (const base of children(child(element, 'rubyBase'), 'r')) this.readRun(base, context);
            break;
          case 'fldChar': {
            const type = attribute(element, 'fldCharType');
            if (type === 'begin') context.field = { isLink: false, isResult: false };
            else if (type === 'separate' && context.field) context.field.isResult = true;
            else if (type === 'end') context.field = null;
            break;
          }
          case 'instrText':
            if (context.field && /^\s*HYPERLINK\b/.test(element.textContent ?? '')) context.field.isLink = true;
            if (/^\s*EQ\b/i.test(element.textContent ?? '')) notes.add('formula');
            break;
          case 'AlternateContent': {
            const version = oneVersion(element);
            if (version) read(version);
            break;
          }
          case 'drawing':
          case 'pict':
          case 'object': {
            // Only the outermost boxes: their own content is read like any other.
            const boxes = [...element.getElementsByTagNameNS('*', 'txbxContent')].filter(
              (box, _, all) => !all.some((other) => other !== box && other.contains(box))
            );
            context.boxes.push(...boxes);
            const hasPicture = ['blip', 'imagedata'].some((name) => element.getElementsByTagNameNS('*', name).length > 0);
            if (hasPicture || boxes.length === 0) notes.add('image');
          }
        }
      }
    };
    read(run);
  }
}

interface InlineContext {
  base: RunProps;
  runs: Run[];
  notes: Set<ParagraphNote>;
  boxes: Element[];
  isLink: boolean;
  /** The field being read: its instructions, then its result. */
  field: { isLink: boolean; isResult: boolean } | null;
}

/** Path of a part that another one refers to; targets are relative to the folder of that part. */
function resolvePath(folder: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const path = folder ? folder.split('/') : [];
  for (const step of target.split('/')) {
    if (step === '..') path.pop();
    else if (step !== '.') path.push(step);
  }
  return path.join('/');
}

/** Where the main text of a Word file is, or null when this is something else. */
export function findDocument(file: OfficeFile): string | null {
  const [rels] = Object.values(file.unpack(['_rels/.rels'], MAX_DOCX_XML_BYTES));
  const target = rels && relationTarget(parseXml(rels), 'officeDocument');
  const path = target ? resolvePath('', target) : 'word/document.xml';
  return file.names.includes(path) && /\.xml$/i.test(path) && !/workbook|presentation/i.test(path) ? path : null;
}

const relationTarget = (rels: Element, type: string) => {
  const found = children(rels, 'Relationship').find((relation) => attribute(relation, 'Type')?.endsWith(`/${type}`));
  return attribute(found, 'Target');
};

/** The paragraphs of a Word file in reading order, tables row by row. */
export function readDocx(file: OfficeFile): Paragraph[] {
  const path = findDocument(file);
  if (!path) throw new OfficeFileError('Đây không phải file Word (.docx).');
  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, Math.max(slash, 0));
  const relsPath = `${folder && `${folder}/`}_rels/${path.slice(slash + 1)}.rels`;
  const relsPart = file.unpack([relsPath], MAX_DOCX_XML_BYTES)[relsPath];
  const rels = relsPart && parseXml(relsPart);
  const pathOf = (type: string, usual: string) => {
    const target = rels ? relationTarget(rels, type) : null;
    return resolvePath(folder, target ?? usual);
  };
  const stylesPath = pathOf('styles', 'styles.xml');
  const numberingPath = pathOf('numbering', 'numbering.xml');

  const parts = file.unpack([path, stylesPath, numberingPath], MAX_DOCX_XML_BYTES);
  const parse = (name: string) => (parts[name] ? parseXml(parts[name]) : null);
  const styles = new Styles(parse(stylesPath));
  const reader = new Reader(styles, new Numbering(parse(numberingPath), styles));
  reader.readPart(child(parse(path), 'body'), null);
  return reader.paragraphs;
}
