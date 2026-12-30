// LỊCH SỬ THAY ĐỔI
// 2026-12-30: markedTextPlaces nhận cả bản đang soạn
// 2026-12-30: thêm mapMarkedTexts, markedTextPlaces cho hình trong quiz
// 2026-12-30: answerLines dùng được ở trang soạn
// 2026-12-30: loại câu NumberAnswer; thêm isAboutNumbers
// 2026-12-29: thêm hasText để hỏi trước khi xóa câu đã có nội dung
// 2026-12-29: tạo file, bản nháp của trình soạn quiz: đổi qua lại với API, so sánh, kiểm tra trước khi lưu (tách từ QuizEditor)

import { quizFormDraftKey, readDraft } from '@/lib/authorDraft';
import { hasFormulas } from '@/lib/formulas';
import { findNumberProblem } from '@/lib/numberAnswer';
import { gatherPassages, groupByPassage } from '@/lib/quizPassages';
import type { ManageQuiz, QuizQuestionType, UpsertQuizInput } from '@/types/api';

const DEFAULT_PASS_PERCENT = 80;
export const MAX_TIME_LIMIT = 300;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
const TYPES: readonly unknown[] = ['SingleChoice', 'TypedAnswer', 'NumberAnswer'] satisfies QuizQuestionType[];

export interface PassageDraft {
  /** Unique among passages and questions. */
  key: number;
  id?: string;
  title: string;
  content: string;
  source: string;
}

/** Keeps the fields of all types, so switching the type back and forth loses nothing. */
export interface QuestionDraft {
  key: number;
  id?: string;
  type: QuizQuestionType;
  prompt: string;
  audioText: string;
  options: string[];
  /** Index in `options`, -1 when not chosen yet. */
  correctOption: number;
  /** One accepted answer per line, of a text or a number. */
  typedAnswers: string;
  explanation: string;
  wordText: string;
  /** `key` of its passage draft. */
  passageKey: number | null;
}

/** A quiz while it is being written. */
export interface QuizForm {
  passPercent: number;
  timeLimit: number | null;
  passages: PassageDraft[];
  /** Those of the same passage always stand together. */
  questions: QuestionDraft[];
  /** What an imported exam left to check by hand. `key` is that of the question. Never sent. */
  issues: { key: number; reason: string }[];
}

/**
 * Which quiz a draft started from. The version alone is not enough: a quiz that is deleted and made again counts from 1.
 */
export interface QuizBase {
  /** Null when there was no quiz yet. */
  version: number | null;
  questionIds: string[];
}

type QuestionInput = UpsertQuizInput['questions'][number];

export function toQuestionDraft(q: QuestionInput, key: number, passageKey: number | null = null): QuestionDraft {
  return {
    key,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    audioText: q.audioText ?? '',
    options: q.type === 'SingleChoice' ? q.options : ['', ''],
    correctOption: q.type === 'SingleChoice' ? q.options.indexOf(q.answers[0]) : -1,
    typedAnswers: q.type === 'SingleChoice' ? '' : q.answers.join('\n'),
    explanation: q.explanation ?? '',
    wordText: q.wordText ?? '',
    passageKey,
  };
}

export function newQuestion(key: number, passageKey: number | null = null): QuestionDraft {
  return {
    key,
    type: 'SingleChoice',
    prompt: '',
    audioText: '',
    options: ['', ''],
    correctOption: -1,
    typedAnswers: '',
    explanation: '',
    wordText: '',
    passageKey,
  };
}

/** Null is a lesson without a quiz: it starts with one blank question. */
export function toQuizForm(quiz: ManageQuiz | null): QuizForm {
  const passages = (quiz?.passages ?? []).map((p, key) => ({
    key,
    id: p.id,
    title: p.title ?? '',
    content: p.content,
    source: p.source ?? '',
  }));
  const passageKeyOf = (id?: string | null) => passages.find((p) => p.id === id)?.key ?? null;
  return {
    passPercent: quiz?.passPercent ?? DEFAULT_PASS_PERCENT,
    timeLimit: quiz?.timeLimitMinutes ?? null,
    passages,
    questions: gatherPassages(
      quiz?.questions.map((q, index) => toQuestionDraft(q, passages.length + index, passageKeyOf(q.passageId))) ?? [newQuestion(0)]
    ),
    issues: [],
  };
}

export const toQuizBase = (quiz: ManageQuiz | null): QuizBase => ({
  version: quiz?.version ?? null,
  questionIds: quiz?.questions.map((q) => q.id) ?? [],
});

export const isSameBase = (a: QuizBase, b: QuizBase) =>
  a.version === b.version && a.questionIds.join() === b.questionIds.join();

/** Also in the fields of the type that is not chosen: they come back with it. */
export const hasText = (d: QuestionDraft) =>
  [d.prompt, d.audioText, ...d.options, d.typedAnswers, d.explanation, d.wordText].some((text) => text.trim());

/** Whether the author works with formulas or numbers here. */
export const isAboutNumbers = (form: QuizForm) =>
  form.questions.some((d) => d.type === 'NumberAnswer' || [d.prompt, ...d.options, d.explanation].some(hasFormulas)) ||
  form.passages.some((p) => hasFormulas(p.title) || hasFormulas(p.content));

/** A new question on its own in which nothing was typed yet. */
export const isBlank = (d: QuestionDraft) => !d.id && d.passageKey === null && !hasText(d);

export const hasAnswer = (d: QuestionDraft) =>
  d.type === 'SingleChoice' ? d.correctOption >= 0 : d.typedAnswers.trim() !== '';

export const quizGroups = (form: QuizForm) =>
  groupByPassage(form.questions, (d) => form.passages.find((p) => p.key === d.passageKey) ?? null);

/** In the order of their questions. Those without any come last. */
export function orderedPassages(form: QuizForm): PassageDraft[] {
  const used = quizGroups(form).flatMap(({ passage }) => passage ?? []);
  return [...used, ...form.passages.filter((p) => !used.includes(p))];
}

/** The keys of all passages and questions from top to bottom, each passage before its questions. */
export function itemOrder(form: QuizForm): number[] {
  const grouped = quizGroups(form).flatMap(({ passage, items }) => [...(passage ? [passage.key] : []), ...items.map((d) => d.key)]);
  return [...grouped, ...form.passages.map((p) => p.key).filter((key) => !grouped.includes(key))];
}

export const answerLines = (d: QuestionDraft) => d.typedAnswers.split('\n').filter((line) => line.trim());

/** `passageKeys`: the passages in the order they are sent, or null for an API that does not know them. */
export function toQuestionInputs(questions: QuestionDraft[], passageKeys: number[] | null): UpsertQuizInput['questions'] {
  return questions.map((d) => {
    const isChoice = d.type === 'SingleChoice';
    return {
      id: d.id,
      type: d.type,
      prompt: d.prompt,
      audioText: d.audioText || null,
      options: isChoice ? d.options : [],
      answers: isChoice
        ? d.options.filter((_, index) => index === d.correctOption)
        : answerLines(d),
      explanation: d.explanation || null,
      wordText: d.wordText || null,
      ...(passageKeys && { passageIndex: d.passageKey === null ? null : passageKeys.indexOf(d.passageKey) }),
    };
  });
}

export function toQuizInput(form: QuizForm, version: number | null, knowsPassages: boolean): UpsertQuizInput {
  const passages = orderedPassages(form);
  return {
    version,
    passPercent: form.passPercent,
    ...(knowsPassages && {
      timeLimitMinutes: form.timeLimit,
      passages: passages.map((p) => ({ id: p.id, title: p.title || null, content: p.content, source: p.source || null })),
    }),
    questions: toQuestionInputs(form.questions, knowsPassages ? passages.map((p) => p.key) : null),
  };
}

/** Changes every text that can hold a picture. */
export const mapMarkedTexts = (form: QuizForm, change: (text: string) => string): QuizForm => ({
  ...form,
  passages: form.passages.map((p) => ({ ...p, title: change(p.title), content: change(p.content) })),
  questions: form.questions.map((d) => ({
    ...d,
    prompt: change(d.prompt),
    options: d.options.map(change),
    explanation: change(d.explanation),
  })),
});

interface MarkedQuiz {
  questions: { type: QuizQuestionType; prompt: string; options: string[]; explanation?: string | null }[];
  passages?: { title?: string | null; content: string }[];
}

/** The texts that can hold a picture and are sent, by where they are. Not the options that a typed answer still has. */
export const markedTextPlaces = ({ questions, passages = [] }: MarkedQuiz): Record<string, string[]> =>
  Object.fromEntries([
    ...questions.map((q, index) => [
      `questions[${index}]`,
      [q.prompt, ...(q.type === 'SingleChoice' ? q.options : []), q.explanation ?? ''],
    ]),
    ...passages.map((p, index) => [`passages[${index}]`, [p.title ?? '', p.content]]),
  ]);

/** What the API would store of it, without ids. */
const storedText = (form: QuizForm) =>
  JSON.stringify(toQuizInput(form, null, true), (name, value: unknown) =>
    name === 'id' ? undefined : typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim().normalize('NFC') || null : value
  );

/** Also when one was saved in the meantime and its questions have ids now. */
export const isSameQuiz = (a: QuizForm, b: QuizForm) => a === b || storedText(a) === storedText(b);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const areTexts = (...values: unknown[]) => values.every((value) => typeof value === 'string');
const isId = (value: unknown) => value === undefined || typeof value === 'string';

function isQuizForm(value: unknown): value is QuizForm {
  if (!isObject(value) || ![value.passages, value.questions, value.issues].every(Array.isArray)) return false;
  const passages = value.passages as unknown[];
  const questions = value.questions as unknown[];
  return (
    typeof value.passPercent === 'number' &&
    (value.timeLimit === null || typeof value.timeLimit === 'number') &&
    passages.every((p) => isObject(p) && Number.isInteger(p.key) && isId(p.id) && areTexts(p.title, p.content, p.source)) &&
    (value.issues as unknown[]).every((issue) => isObject(issue) && Number.isInteger(issue.key) && areTexts(issue.reason)) &&
    questions.length > 0 &&
    questions.every(
      (d) =>
        isObject(d) &&
        Number.isInteger(d.key) &&
        isId(d.id) &&
        TYPES.includes(d.type) &&
        areTexts(d.prompt, d.audioText, d.typedAnswers, d.explanation, d.wordText) &&
        Array.isArray(d.options) &&
        areTexts(...(d.options as unknown[])) &&
        Number.isInteger(d.correctOption) &&
        (d.passageKey === null || Number.isInteger(d.passageKey))
    )
  );
}

const isQuizBase = (value: unknown): value is QuizBase =>
  isObject(value) &&
  (value.version === null || Number.isInteger(value.version)) &&
  Array.isArray(value.questionIds) &&
  areTexts(...(value.questionIds as unknown[]));

export const readQuizFormDraft = (userId: string, lessonId: string) =>
  readDraft(quizFormDraftKey(userId, lessonId), isQuizForm, isQuizBase);

/** What is open in the editor: the settings of the quiz, or the key of a passage or a question. */
export type QuizItem = 'settings' | number;

export interface QuizProblem {
  item: QuizItem;
  /** `data-field` of the control to correct. */
  field: string;
  message: string;
}

/**
 * Everything that keeps the quiz from being saved, from top to bottom. The browser would only check the question that is
 * on screen. Lengths are left to the API: text fields already stop at them.
 */
export function findProblems(form: QuizForm): QuizProblem[] {
  const problems: QuizProblem[] = [];
  const add = (item: QuizItem, field: string, message: string) => problems.push({ item, field, message });

  if (!Number.isInteger(form.passPercent) || form.passPercent < 1 || form.passPercent > 100) {
    add('settings', 'passPercent', 'Ngưỡng đạt phải là số nguyên từ 1 đến 100.');
  }
  if (form.timeLimit !== null && (!Number.isInteger(form.timeLimit) || form.timeLimit < 1 || form.timeLimit > MAX_TIME_LIMIT)) {
    add('settings', 'timeLimit', `Giới hạn thời gian phải là số nguyên từ 1 đến ${MAX_TIME_LIMIT} phút, hoặc để trống.`);
  }

  const checkQuestion = (d: QuestionDraft) => {
    if (!d.prompt.trim()) add(d.key, 'prompt', 'Chưa có câu hỏi.');
    if (d.type !== 'SingleChoice') {
      const problem =
        answerLines(d).length === 0
          ? 'Chưa có đáp án.'
          : d.type === 'NumberAnswer' && answerLines(d).map(findNumberProblem).find((found) => found !== null);
      if (problem) add(d.key, 'typedAnswers', problem);
      return;
    }
    d.options.forEach((option, index) => {
      if (!option.trim()) add(d.key, `option-${index}`, `Lựa chọn ${index + 1} còn trống.`);
    });
    if (d.correctOption < 0) add(d.key, 'correct', 'Chưa đánh dấu đáp án đúng.');
  };
  for (const key of itemOrder(form)) {
    const question = form.questions.find((d) => d.key === key);
    if (question) {
      checkQuestion(question);
      continue;
    }
    const passage = form.passages.find((p) => p.key === key)!;
    if (!passage.content.trim()) add(key, 'content', 'Chưa có nội dung bài đọc.');
    if (form.questions.every((d) => d.passageKey !== key)) add(key, 'addQuestion', 'Bài đọc cần ít nhất một câu hỏi.');
  }
  return problems;
}
