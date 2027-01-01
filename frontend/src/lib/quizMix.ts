// LỊCH SỬ THAY ĐỔI
// 2027-01-01: nói đúng những câu sẽ bị đổi, cả khi bài đọc đã bị xóa khỏi nháp
// 2027-01-01: tạo file, ghép đề từ câu có sẵn trong khóa: câu đã lấy, câu cần tránh, đổi câu, bỏ lượt

import { findProblems, newQuestion, quizGroups, toQuestionDraft, toQuestionInputs } from '@/lib/quizForm';
import type { PassageDraft, QuestionDraft, QuizForm } from '@/lib/quizForm';
import { gatherPassages, groupByPassage, questionRange } from '@/lib/quizPassages';
import type {
  CourseQuizSummary,
  MixShortfall,
  QuizMix,
  QuizMixAvoid,
  QuizMixInput,
  QuizMixPick,
  QuizQuestionType,
  UpsertQuizInput,
} from '@/types/api';

/** Same limits as QuizMixRequestValidator. */
const MAX_AVOID_QUESTIONS = 300;
const MAX_AVOID_PASSAGES = 100;

type QuestionText = Omit<QuizMix['questions'][number], 'lessonId' | 'passageIndex'>;

/** What was taken as a whole: a question, or a passage with its questions. */
export interface MixUnit {
  passage: QuizMix['passages'][number] | null;
  questions: QuestionText[];
}

/** How something was asked for, to ask for another one of the same. */
type MixSource = Pick<QuizMixInput, 'types' | 'prefersMissed'> & { takeId: number; pick: QuizMixPick };

/** A unit in the draft, as it was when it was taken. Only known until the page is left. */
export interface TakenUnit extends MixSource {
  original: MixUnit;
  /** Of its drafts, in the order of `original.questions`. */
  questionKeys: number[];
  passageKey: number | null;
}

export interface MixRow {
  name: string;
  wantedCount: number;
  takenCount: number;
  shortfall: MixShortfall | null;
}

/** An older API does not say what the quizzes contain, and cannot mix either. */
export const canMix = (quizzes: CourseQuizSummary[] | undefined, exceptLessonId?: string) =>
  quizzes?.some(({ lessonId, questionGroups }) => lessonId !== exceptLessonId && questionGroups && questionGroups.length > 0) ?? false;

/** A passage counts only when all of its questions are of these types, as the API takes them. */
export const availableCount = (quizzes: CourseQuizSummary[], types: QuizQuestionType[]) =>
  quizzes
    .flatMap(({ questionGroups }) => questionGroups ?? [])
    .filter((group) => group.types.every((type) => types.includes(type)))
    .reduce((sum, { count }) => sum + count, 0);

const SHORTFALLS: Record<MixShortfall, string> = {
  NotEnough: 'vì không còn câu nào khác ở đây',
  WholePassages: 'vì bài đọc đi cả cụm',
  NoPassageRoom: 'vì đề đã hết chỗ cho bài đọc',
  SourceGone: 'vì ở đây không còn quiz nào, có thể vừa bị xóa',
};

export const mixRowText = ({ name, wantedCount, takenCount, shortfall }: MixRow) =>
  shortfall
    ? `${name}: xin ${wantedCount}, ${takenCount > 0 ? `lấy được ${takenCount}` : 'không lấy được câu nào'}, ${SHORTFALLS[shortfall]}.`
    : `${name}: ${takenCount} câu.`;

/** The drafts of what the API gave. `sourceOf` a question, by the lesson it is from. */
export function toTaken(mix: QuizMix, sourceOf: (lessonId: string) => MixSource, nextKey: () => number) {
  const passages: PassageDraft[] = [];
  const questions: QuestionDraft[] = [];
  const units: TakenUnit[] = [];
  const groups = groupByPassage(mix.questions, (q) => q.passageIndex).flatMap(({ passage, items }) =>
    passage === null
      ? items.map((item) => ({ passage: null as MixUnit['passage'], items: [item] }))
      : { passage: mix.passages[passage], items }
  );
  for (const { passage, items } of groups) {
    const passageKey = passage && nextKey();
    if (passage) {
      passages.push({ key: passageKey!, title: passage.title ?? '', content: passage.content, source: passage.source ?? '' });
    }
    const drafts = items.map((q) => toQuestionDraft(q, nextKey(), passageKey));
    questions.push(...drafts);
    units.push({
      ...sourceOf(items[0].lessonId),
      original: { passage, questions: items },
      questionKeys: drafts.map(({ key }) => key),
      passageKey,
    });
  }
  return { passages, questions, units };
}

export const findUnit = (units: TakenUnit[], questionKey: number) => units.find((unit) => unit.questionKeys.includes(questionKey));

/** Questions of this unit that are still there, without those the author has added to its passage. */
export const countLeft = (form: QuizForm, unit: TakenUnit) => form.questions.filter((d) => unit.questionKeys.includes(d.key)).length;

const isAdded = (d: QuestionDraft, unit: TakenUnit) =>
  unit.passageKey !== null && d.passageKey === unit.passageKey && !unit.questionKeys.includes(d.key);

const contentOf = ({ key: _key, id: _id, ...content }: QuestionDraft) => JSON.stringify(content);

/** What the author has written in these units, and would lose with them. Empty when nothing. */
export function describeLoss(form: QuizForm, units: TakenUnit[]): string {
  const numbers = (isLost: (d: QuestionDraft, unit: TakenUnit) => boolean) =>
    form.questions.flatMap((d, index) => (units.some((unit) => isLost(d, unit)) ? [index + 1] : []));
  const edited = numbers((d, unit) => {
    const index = unit.questionKeys.indexOf(d.key);
    return index >= 0 && contentOf(d) !== contentOf(toQuestionDraft(unit.original.questions[index], d.key, unit.passageKey));
  });
  const added = numbers(isAdded);
  const editedPassages = units.filter(({ passageKey, original }) => {
    const passage = form.passages.find(({ key }) => key === passageKey);
    return (
      passage &&
      original.passage &&
      (passage.title !== (original.passage.title ?? '') ||
        passage.content !== original.passage.content ||
        passage.source !== (original.passage.source ?? ''))
    );
  }).length;
  return [
    edited.length > 0 && `câu đã sửa tay: ${edited.join(', ')}`,
    added.length > 0 && `câu bạn tự thêm vào bài đọc: ${added.join(', ')}`,
    editedPassages > 0 && `${editedPassages} bài đọc đã sửa tay`,
  ]
    .filter(Boolean)
    .join('; ');
}

/** What goes when this unit is swapped: "câu này", "cả bài đọc", "câu 2 đến 4", or "câu 2, 3, 5". */
export function swapTarget(form: QuizForm, unit: TakenUnit): string {
  const hasPassage = form.passages.some(({ key }) => key === unit.passageKey);
  // The author may have deleted the passage, or taken questions out of it.
  const alone = form.questions.flatMap((d, index) =>
    unit.questionKeys.includes(d.key) && !(hasPassage && d.passageKey === unit.passageKey) ? [index] : []
  );
  if (!hasPassage && alone.length === 1) return 'câu này';
  const isRow = alone[alone.length - 1] - alone[0] === alone.length - 1;
  const questions = isRow ? questionRange(alone[0], alone.length) : `câu ${alone.map((index) => index + 1).join(', ')}`;
  return [hasPassage && 'cả bài đọc', alone.length > 0 && questions].filter(Boolean).join(' và ');
}

/** Takes them out with their passages, and puts something else where the first of them was. */
export function replaceUnits(
  form: QuizForm,
  units: TakenUnit[],
  added: { passages: PassageDraft[]; questions: QuestionDraft[] },
  nextKey: () => number
): QuizForm {
  const isGone = (d: QuestionDraft) => units.some((unit) => unit.questionKeys.includes(d.key) || isAdded(d, unit));
  const first = form.questions.findIndex(isGone);
  const before = form.questions.slice(0, Math.max(first, 0));
  const after = form.questions.slice(before.length).filter((d) => !isGone(d));
  // Apart from their passage, the old ones may have stood in the middle of another one.
  const questions = gatherPassages([...before, ...added.questions, ...after]);
  return {
    ...form,
    passages: [...form.passages.filter(({ key }) => units.every((unit) => unit.passageKey !== key)), ...added.passages],
    // The editor always has a question.
    questions: questions.length > 0 ? questions : [newQuestion(nextKey())],
  };
}

// What no stored question or passage can have: the API would refuse it, and with it everything else.
const fits = (text: string | null, maxLength: number) =>
  text === null || (!text.includes('\0') && text.trim().normalize('NFC').length <= maxLength);
const isStorable = (q: Pick<QuestionText, 'prompt' | 'audioText' | 'options' | 'answers'>) =>
  fits(q.prompt, 1000) &&
  fits(q.audioText, 500) &&
  [q.options, q.answers].every((texts) => texts.length <= 10 && texts.every((text) => fits(text, 300)));

/**
 * What must not be taken: the draft, what its taken questions were before they were edited, and those that were swapped
 * for others (`swapped`, the oldest first). When there is too much, the oldest swapped ones may come back.
 */
export function toAvoid(form: QuizForm, taken: TakenUnit[], swapped: MixUnit[]): QuizMixAvoid {
  const questions: QuizMixAvoid['questions'] = [];
  const passages: QuizMixAvoid['passages'] = [];
  const seen = new Set<string>();
  /** False when there is no room. */
  const add = ({ passage, questions: items }: MixUnit): boolean => {
    const unseen = items
      .map(({ type, prompt, audioText, options, answers }) => ({ type, prompt, audioText, options, answers }))
      .filter((q) => {
        const id = JSON.stringify([q, passage?.title || null, passage?.content]);
        return !seen.has(id) && seen.add(id);
      });
    if (unseen.length === 0) return true;
    if (questions.length + unseen.length > MAX_AVOID_QUESTIONS || passages.length + (passage ? 1 : 0) > MAX_AVOID_PASSAGES) return false;
    const passageIndex = passage ? passages.push({ title: passage.title, content: passage.content }) - 1 : null;
    questions.push(...unseen.map((q) => ({ ...q, passageIndex })));
    return true;
  };

  // A question that cannot be saved yet is no copy of one that was.
  const unfinished = new Set(findProblems(form).map(({ item }) => item));
  for (const { passage, items } of quizGroups(form)) {
    if (passage && unfinished.has(passage.key)) continue;
    const finished = toQuestionInputs(items.filter(({ key }) => !unfinished.has(key)), null) as UpsertQuizInput['questions'];
    if (passage && !(fits(passage.title, 200) && fits(passage.content, 10_000))) continue;
    add({
      passage: passage && { title: passage.title || null, content: passage.content, source: null },
      questions: finished.filter(isStorable),
    });
  }
  const left = new Set(form.questions.map(({ key }) => key));
  for (const { original, questionKeys } of taken) {
    add({ ...original, questions: original.questions.filter((_, index) => left.has(questionKeys[index])) });
  }
  for (const unit of [...swapped].reverse()) if (!add(unit)) break;
  return { questions, passages };
}
