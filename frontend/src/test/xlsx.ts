// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, chuyển từ examSheet.test.ts để test từ vựng dùng chung

import { strToU8, zipSync } from 'fflate';

const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** A cell: text, a number, or its XML from `raw`. */
export type Cell = string | number | null | { type: string; style?: number; xml: string };
export interface TestSheet {
  name: string;
  /** Null is an empty row. */
  rows: (Cell[] | null)[];
  isHidden?: boolean;
  merged?: string[];
}
export const raw = (type: string, xml: string, style = 0): Cell => ({ type, xml, style });
export const rich = (...runs: [string, string][]) =>
  runs.map(([text, format]) => `<r><rPr>${format}</rPr><t xml:space="preserve">${text}</t></r>`).join('');
export const inline = (...runs: [string, string][]) => raw('inlineStr', `<is>${rich(...runs)}</is>`);

/** The bytes of a workbook. */
export function xlsx(sheets: TestSheet[], shared: string[] = []): Uint8Array {
  const cellXml = (cell: Cell, reference: string) => {
    if (cell === null) return '';
    if (typeof cell === 'number') return `<c r="${reference}"><v>${cell}</v></c>`;
    if (typeof cell === 'string') return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${cell}</t></is></c>`;
    return `<c r="${reference}" s="${cell.style}" t="${cell.type}">${cell.xml}</c>`;
  };
  const files: Record<string, string> = {
    '[Content_Types].xml': '<Types/>',
    'xl/workbook.xml': `<workbook ${S} xmlns:r="${REL}"><sheets>${sheets
      .map(({ name, isHidden }, i) => `<sheet name="${name}" sheetId="${i + 1}" ${isHidden ? 'state="hidden"' : ''} r:id="rId${i + 1}"/>`)
      .join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('')}<Relationship Id="s" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="t" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    // Styles 1 and 2: a date and a percentage.
    'xl/styles.xml': `<styleSheet ${S}><cellXfs>${[0, 14, 9].map((id) => `<xf numFmtId="${id}" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`,
    'xl/sharedStrings.xml': `<sst ${S}>${shared.map((text) => `<si>${text}</si>`).join('')}</sst>`,
  };
  sheets.forEach(({ rows, merged = [] }, i) => {
    const data = rows
      .map((row, r) => row && `<row r="${r + 1}">${row.map((cell, c) => cellXml(cell, `${String.fromCharCode(65 + c)}${r + 1}`)).join('')}</row>`)
      .join('');
    files[`xl/worksheets/sheet${i + 1}.xml`] =
      `<worksheet ${S}><sheetData>${data}</sheetData><mergeCells>${merged.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells></worksheet>`;
  });
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}
