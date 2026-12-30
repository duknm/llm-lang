// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, đọc câu trả lời là số để nhắc người học và kiểm tra đáp án của người dạy

/**
 * Reads what was typed as an exact number. Only for hints and to check the answers of an author: grading is up to the
 * API, whose NumberAnswer.cs has the same rules. Both run number-cases.json.
 */

export const MAX_NUMBERS = 6;

/** In lowest terms, with a positive denominator. */
type Fraction = [numerator: bigint, denominator: bigint];

const GROUP = '[1-9][0-9]{0,2}';
/** Digits before and after the decimal sign. One comma alone is always a decimal sign. */
const DECIMALS = [
  new RegExp(`^(${GROUP}(?:\\.[0-9]{3})+)(?:,([0-9]+))?$`),
  new RegExp(`^(${GROUP}(?:,[0-9]{3}){2,})$`),
  new RegExp(`^(${GROUP}(?:,[0-9]{3})+)\\.([0-9]+)$`),
  new RegExp(`^(${GROUP}(?: [0-9]{3})+)(?:[.,]([0-9]+))?$`),
  /^([0-9]+)(?:[.,]([0-9]+))?$/,
];

function toFraction(numerator: bigint, denominator: bigint): Fraction {
  let [a, b] = [numerator, denominator];
  while (b) [a, b] = [b, a % b];
  return [numerator / a, denominator / a];
}

/** All meanings of a number without a sign or a fraction bar. */
const readDecimal = (text: string): Fraction[] =>
  DECIMALS.flatMap((pattern) => {
    const match = pattern.exec(text);
    if (!match) return [];
    const decimals = match[2] ?? '';
    return [toFraction(BigInt(match[1].replace(/[^0-9]/g, '') + decimals), 10n ** BigInt(decimals.length))];
  });

function readNumber(text: string): Fraction[] {
  const match = /^([-−–+]?) ?([0-9].*)$/.exec(text);
  if (!match) return [];
  const sides = match[2].split('/').map((side) => side.trim());
  const meanings: Fraction[] = [];
  if (sides.length === 1) meanings.push(...readDecimal(sides[0]));
  if (sides.length === 2) {
    const denominators = readDecimal(sides[1]).filter(([numerator]) => numerator > 0n);
    for (const [a, b] of readDecimal(sides[0])) {
      for (const [c, d] of denominators) meanings.push(toFraction(a * d, b * c));
    }
    // "1 1/2"
    const mixed = /^([1-9][0-9]*) ([1-9][0-9]*)$/.exec(sides[0]);
    if (mixed && /^[1-9][0-9]*$/.test(sides[1])) {
      const [whole, numerator, denominator] = [BigInt(mixed[1]), BigInt(mixed[2]), BigInt(sides[1])];
      if (numerator < denominator) meanings.push(toFraction(whole * denominator + numerator, denominator));
    }
  }
  const sign = match[1] === '' || match[1] === '+' ? 1n : -1n;
  return [...new Map(meanings.map(([a, b]): [string, Fraction] => [`${a}/${b}`, [sign * a, b]])).values()];
}

/** Like CleanLine of the API. */
const cleanLine = (text: string) => text.replace(/[\u200B\u2060\uFEFF]/g, '').normalize('NFC').trim().replace(/\s+/g, ' ');

/** Every number in the text, each with all its meanings, or null when it cannot be read. */
export function readNumbers(text: string): Fraction[][] | null {
  const parts = cleanLine(text).split(';').map((part) => part.trim());
  if (parts.length > MAX_NUMBERS) return null;
  const numbers = parts.map(readNumber);
  return numbers.every((meanings) => meanings.length > 0) ? numbers : null;
}

/** In a way that has only one meaning: as a decimal number when it ends, or else as a fraction. */
function write([numerator, denominator]: Fraction): string {
  let [length, power] = [0, 1n];
  // The length of the decimals is at most that of the binary digits.
  while (power % denominator !== 0n && length < denominator.toString(2).length) [length, power] = [length + 1, power * 10n];
  if (power % denominator !== 0n) return `${numerator}/${denominator}`;
  const scaled = (numerator * power) / denominator;
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(length + 1, '0');
  const whole = digits.slice(0, digits.length - length);
  return `${scaled < 0n ? '-' : ''}${whole}${length > 0 ? `,${digits.slice(-length)}` : ''}`;
}

/** Why the text cannot be an accepted answer, or null: each number needs exactly one meaning. Worded like the API. */
export function findNumberProblem(answer: string): string | null {
  const text = answer.trim();
  if (text.split(';').length > MAX_NUMBERS) return `Đáp án "${text}" có quá nhiều số, tối đa ${MAX_NUMBERS} số.`;
  const numbers = readNumbers(text);
  if (!numbers) return `Đáp án "${text}" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.`;
  const unclear = numbers.find((meanings) => meanings.length > 1);
  return unclear ? `Đáp án "${text}" có nhiều cách hiểu. Hãy viết ${unclear.map(write).join(' hoặc ')}.` : null;
}
