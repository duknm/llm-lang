// LỊCH SỬ THAY ĐỔI
// 2026-12-29: bài đọc giữ câu dẫn để hiện trong khung xem trước
// 2026-12-28: tạo file

import { MAX_QUESTIONS } from '@/lib/quizPassages';
import type { QuizQuestionType } from '@/types/api';

export interface ImportedQuestion {
  /** Where it stands in the file: "Câu 12 (PHẦN II)" or "Dòng 12". */
  place: string;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  /** Empty when the file does not say it, or not clearly enough. */
  answers: string[];
  /** Where the answer was found, e.g. "bảng đáp án". */
  answerSource: string | null;
  explanation: string;
  /** Position in `passages`. */
  passage: number | null;
  /** What the author has to look at. */
  issues: string[];
}

export interface ImportedPassage {
  /** The instruction above it in a Word file. Only shown before importing: its question numbers may change in the quiz. */
  lead?: string;
  title: string;
  content: string;
  source: string;
}

/** What was understood of a Word or Excel file. Nothing is left out without a word. */
export interface ImportedExam {
  questions: ImportedQuestion[];
  passages: ImportedPassage[];
  /** Questions that cannot be put into the quiz: only their text is shown. */
  unreadable: { place: string; text: string; reason: string }[];
  /** Text that belongs to no question. */
  unused: { place: string; text: string }[];
  /** About the file as a whole. */
  notes: string[];
  /** Why the file cannot be used as it is. The issues of its questions are then left out. */
  problem: string | null;
}

export const MAX_EXAM_FILE_BYTES = 10 * 1024 * 1024;

export const NO_ANSWER = 'Chưa có đáp án.';

/** Same limits as the validators of the API. */
const MAX_PROMPT = 1000;
const MAX_OPTION = 300;
const MAX_EXPLANATION = 2000;
const MAX_PASSAGE = 10_000;
const MAX_PASSAGE_TITLE = 200;
const MAX_PASSAGE_SOURCE = 300;
const MAX_TYPED_ANSWERS = 10;
export const MAX_OPTIONS = 6;

/** Several accepted answers. A slash needs spaces around it: "/siːt/" is one answer. */
export const splitAnswers = (text: string) =>
  text
    .split(/;|\s\/\s/)
    .map((answer) => answer.trim())
    .filter(Boolean);

/** For comparing texts whatever their marks, spaces and case. */
export const plainKey = (text: string) =>
  text.replace(/\[\/?[ub]\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

export const literalMarks = (text: string) => /\[\/?[ub]\]/.test(text);
export const LITERAL_MARKS = 'Trong file có sẵn chữ [u] hoặc [b]: web sẽ hiểu là gạch chân, in đậm.';

/** The checks that Word and Excel have in common, once every question is read. */
export function finishExam(exam: Omit<ImportedExam, 'problem'>, restarts = 0): ImportedExam {
  const { questions, passages } = exam;
  const total = questions.length + exam.unreadable.length;
  if (total > MAX_QUESTIONS) {
    return {
      ...exam,
      questions: questions.map((question) => ({ ...question, issues: [] })),
      problem:
        `File có ${total} câu, mỗi quiz tối đa ${MAX_QUESTIONS} câu. ` +
        (restarts > 0 ? 'Có vẻ file gồm nhiều đề: hãy tách mỗi đề thành một file.' : 'Hãy chia thành nhiều file.'),
    };
  }

  const seenPassages = new Set<number>();
  for (const question of questions) {
    const { prompt, options, answers, explanation, issues } = question;
    const passage = question.passage === null ? null : passages[question.passage];
    if (prompt.length > MAX_PROMPT) issues.push(`Câu hỏi dài ${prompt.length} ký tự, tối đa ${MAX_PROMPT}.`);
    if (options.some((option) => option.length > MAX_OPTION)) issues.push(`Có lựa chọn dài quá ${MAX_OPTION} ký tự.`);
    if (answers.length > MAX_TYPED_ANSWERS) issues.push(`Có ${answers.length} đáp án, tối đa ${MAX_TYPED_ANSWERS}.`);
    if (question.type === 'TypedAnswer' && answers.some((answer) => answer.length > MAX_OPTION)) {
      issues.push(`Có đáp án dài quá ${MAX_OPTION} ký tự.`);
    }
    if (explanation.length > MAX_EXPLANATION) {
      issues.push(`Giải thích dài ${explanation.length} ký tự, tối đa ${MAX_EXPLANATION}.`);
    }
    // Empty ones were already reported by the sheet that they come from.
    const written = options.filter(Boolean);
    if (new Set(written).size < written.length) issues.push('Có hai lựa chọn giống nhau.');
    const marked = [prompt, ...options, passage?.content ?? ''].some((text) => text.includes('[u]'));
    if (/\bunderlined\b|gạch (chân|dưới)/i.test(prompt) && !marked) {
      issues.push('Đề nói tới phần gạch chân nhưng không thấy chữ nào được gạch chân.');
    }
    if (passage && !seenPassages.has(question.passage!)) {
      seenPassages.add(question.passage!);
      if (passage.content.length > MAX_PASSAGE) {
        issues.push(`Bài đọc dài ${passage.content.length} ký tự, tối đa ${MAX_PASSAGE}.`);
      }
      if (passage.title.length > MAX_PASSAGE_TITLE) issues.push(`Tiêu đề bài đọc dài quá ${MAX_PASSAGE_TITLE} ký tự.`);
      if (passage.source.length > MAX_PASSAGE_SOURCE) issues.push(`Nguồn của bài đọc dài quá ${MAX_PASSAGE_SOURCE} ký tự.`);
    }
    if (answers.length === 0) issues.push(NO_ANSWER);
    question.issues = [...new Set(issues)];
  }
  return { ...exam, problem: null };
}
