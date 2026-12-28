// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm MAX_QUESTIONS, MAX_PASSAGES (chuyển từ QuizEditor) để nhập chương từ file dùng chung
// 2026-12-28: tạo file

/** Same limits as UpsertQuizRequestValidator. */
export const MAX_QUESTIONS = 100;
export const MAX_PASSAGES = 20;

export interface PassageGroup<T, P> {
  /** Null for questions on their own. */
  passage: P | null;
  /** Position of the first item in the whole list, from 0. */
  start: number;
  items: T[];
}

/** Neighbouring questions of the same passage. A passage comes twice when its questions do not stand together. */
export function groupByPassage<T, P>(items: T[], passageOf: (item: T) => P | null): PassageGroup<T, P>[] {
  const groups: PassageGroup<T, P>[] = [];
  items.forEach((item, index) => {
    const passage = passageOf(item);
    const last = groups[groups.length - 1];
    if (last && last.passage === passage) last.items.push(item);
    else groups.push({ passage, start: index, items: [item] });
  });
  return groups;
}

/** "câu 23 đến 28", or "câu 23" for a single one. */
export function questionRange(start: number, count: number): string {
  return count === 1 ? `câu ${start + 1}` : `câu ${start + 1} đến ${start + count}`;
}

/** What the editor moves around. The functions below always keep the questions of a passage together. */
interface Movable {
  key: number;
  passageKey: number | null;
}

/** What moves as one: a question on its own, or a passage with all its questions. */
const unitsOf = <T extends Movable>(items: T[]): T[][] =>
  groupByPassage(items, (item) => item.passageKey).flatMap((g) => (g.passage === null ? g.items.map((item) => [item]) : [g.items]));

/** The list itself when there is nowhere to go. */
function swap<T>(list: T[], index: number, offset: 1 | -1): T[] {
  if (index + offset < 0 || index + offset >= list.length) return list;
  const next = [...list];
  [next[index], next[index + offset]] = [next[index + offset], next[index]];
  return next;
}

/** Puts questions that an older API has torn apart back with the first ones of their passage. */
export function gatherPassages<T extends Movable>(items: T[]): T[] {
  const seen = new Set<number>();
  return items.flatMap((item) => {
    if (item.passageKey === null) return [item];
    if (seen.has(item.passageKey)) return [];
    seen.add(item.passageKey);
    return items.filter((other) => other.passageKey === item.passageKey);
  });
}

/** Inside its passage, or past a whole neighbour when it is on its own. Returns `items` itself when it cannot move. */
export function moveQuestion<T extends Movable>(items: T[], key: number, offset: 1 | -1): T[] {
  const index = items.findIndex((item) => item.key === key);
  const { passageKey } = items[index];
  if (passageKey === null) return moveUnit(items, (unit) => unit[0].key === key, offset);
  return items[index + offset]?.passageKey === passageKey ? swap(items, index, offset) : items;
}

/** Moves a passage with all its questions. Returns `items` itself when it cannot move. */
export function movePassage<T extends Movable>(items: T[], passageKey: number, offset: 1 | -1): T[] {
  return moveUnit(items, (unit) => unit[0].passageKey === passageKey, offset);
}

function moveUnit<T extends Movable>(items: T[], isIt: (unit: T[]) => boolean, offset: 1 | -1): T[] {
  const units = unitsOf(items);
  const index = units.findIndex(isIt);
  if (index < 0) return items;
  const moved = swap(units, index, offset);
  return moved === units ? items : moved.flat();
}

/** Adds a question to the end of its passage, or of the list when the passage has none yet. */
export function insertQuestion<T extends Movable>(items: T[], question: T): T[] {
  const last = question.passageKey === null ? -1 : items.map((item) => item.passageKey).lastIndexOf(question.passageKey);
  return last < 0 ? [...items, question] : [...items.slice(0, last + 1), question, ...items.slice(last + 1)];
}

/** Gives a question to another passage, or to none: it then stands right after the passage it leaves. */
export function assignPassage<T extends Movable>(items: T[], key: number, passageKey: number | null): T[] {
  const question = items.find((item) => item.key === key)!;
  const changed = { ...question, passageKey };
  const others = items.filter((item) => item !== question);
  if (passageKey !== null && others.some((item) => item.passageKey === passageKey)) return insertQuestion(others, changed);
  const left = question.passageKey === null ? -1 : others.map((item) => item.passageKey).lastIndexOf(question.passageKey);
  if (left < 0) return items.map((item) => (item === question ? changed : item));
  return [...others.slice(0, left + 1), changed, ...others.slice(left + 1)];
}
