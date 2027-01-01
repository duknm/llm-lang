// LỊCH SỬ THAY ĐỔI
// 2027-01-01: đường dẫn để ghép đề và in đề
// 2026-12-30: thêm bài về nhà: tải, lọc, sắp thứ tự và đường dẫn
// 2026-12-29: NO_EXERCISE_FILTER cho nút Xóa bộ lọc
// 2026-12-29: tạo file, phần dùng chung của tab Bài tập: tải dữ liệu, bộ lọc, thứ tự người làm và đường dẫn sang bài làm của họ

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { searchText } from '@/lib/utils';
import type { AssignmentSummary, CourseQuizSummary, QuestionStats, QuizLearner } from '@/types/api';

export const useCourseQuizzes = (courseId: string) =>
  useQuery({ queryKey: ['manage-course-quizzes', courseId], queryFn: () => apiClient.getCourseQuizzes(courseId) });

export const useCourseQuiz = (courseId: string, lessonId: string | undefined) =>
  useQuery({
    queryKey: ['manage-course-quiz', courseId, lessonId],
    queryFn: () => apiClient.getCourseQuiz(courseId, lessonId!),
    enabled: lessonId !== undefined,
  });

/** Homework. An older API has none of it: 404. */
export const useAssignments = (courseId: string) =>
  useQuery({ queryKey: ['manage-assignments', courseId], queryFn: () => apiClient.getAssignments(courseId) });

export const useAssignment = (id: string) =>
  useQuery({ queryKey: ['manage-assignment', id], queryFn: () => apiClient.getAssignment(id) });

export const useAssignmentResults = (id: string | undefined) =>
  useQuery({
    queryKey: ['manage-assignment-results', id],
    queryFn: () => apiClient.getAssignmentResults(id!),
    enabled: id !== undefined,
  });

/** `homework`, `waiting` and `lessons` are for a course that has homework. */
export const EXERCISE_STATES = {
  homework: 'Bài về nhà',
  waiting: 'Đang chờ nộp',
  lessons: 'Quiz trong chương',
  taken: 'Đã có người làm',
  untaken: 'Chưa ai làm',
};

export interface ExerciseFilter {
  text: string;
  /** Empty means any. */
  state: keyof typeof EXERCISE_STATES | '';
}

export const NO_EXERCISE_FILTER: ExerciseFilter = { text: '', state: '' };

/** An address can be typed by hand: what is not known does not filter. */
export function readExerciseFilter(params: URLSearchParams): ExerciseFilter {
  const wanted = params.get('state');
  const state = (Object.keys(EXERCISE_STATES) as (keyof typeof EXERCISE_STATES)[]).find((known) => known === wanted) ?? '';
  return { text: params.get('q') ?? '', state };
}

/** For the address, without what is empty. */
export const exerciseFilterParams = ({ text, state }: ExerciseFilter) => ({ ...(text && { q: text }), ...(state && { state }) });

export function filterExercises(quizzes: CourseQuizSummary[], { text, state }: ExerciseFilter) {
  const wanted = searchText(text.trim());
  return quizzes.filter(
    ({ title, attemptedLearners }) =>
      (!state || state === 'lessons' || state === (attemptedLearners > 0 ? 'taken' : 'untaken')) &&
      searchText(title).includes(wanted)
  );
}

/** Someone can still submit it in time. */
export const isWaiting = ({ assignedAt, dueAt, learnerCount, submittedLearners, overdueLearners }: AssignmentSummary) =>
  assignedAt !== null &&
  // Nobody is in the class yet.
  (learnerCount === 0 ? Date.parse(dueAt) > Date.now() : submittedLearners + overdueLearners < learnerCount);

/** Waiting ones first, the next due first; then drafts; then what is over, the latest first. */
export function filterAssignments(assignments: AssignmentSummary[], { text, state }: ExerciseFilter) {
  const wanted = searchText(text.trim());
  const rank = (item: AssignmentSummary) => (isWaiting(item) ? 0 : item.assignedAt === null ? 1 : 2);
  return assignments
    .filter(
      (item) =>
        (!state ||
          state === 'homework' ||
          (state === 'waiting' && isWaiting(item)) ||
          state === (item.submittedLearners > 0 ? 'taken' : 'untaken')) &&
        searchText(item.title).includes(wanted)
    )
    .sort((a, b) => {
      const order = rank(a) - rank(b);
      return order || (Date.parse(a.dueAt) - Date.parse(b.dueAt)) * (rank(a) === 2 ? -1 : 1);
    });
}

export const TAKER_SORTS = {
  low: { label: 'Điểm thấp trước', compare: (a: QuizLearner, b: QuizLearner) => a.scorePercent - b.scorePercent },
  high: { label: 'Điểm cao trước', compare: (a: QuizLearner, b: QuizLearner) => b.scorePercent - a.scorePercent },
  recent: { label: 'Nộp gần nhất', compare: (a: QuizLearner, b: QuizLearner) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt) },
  name: { label: 'Tên', compare: (a: QuizLearner, b: QuizLearner) => a.displayName.localeCompare(b.displayName, 'vi') },
};
export type TakerSort = keyof typeof TAKER_SORTS;
const DEFAULT_SORT: TakerSort = 'low';

/** Of the address. Anything unknown is the default. */
export const toTakerSort = (text: string | null) =>
  (Object.keys(TAKER_SORTS) as TakerSort[]).find((sort) => sort === text) ?? DEFAULT_SORT;

export const sortTakers = (takers: QuizLearner[], sort: TakerSort) => [...takers].sort(TAKER_SORTS[sort].compare);

const search = (params: Record<string, string>, sort: TakerSort) => {
  const text = new URLSearchParams({ ...params, ...(sort !== DEFAULT_SORT && { sort }) }).toString();
  return text && `?${text}`;
};

/** The results of one lesson. */
export const resultLink = (courseId: string, lessonId: string, sort: TakerSort = DEFAULT_SORT) =>
  `/manage/courses/${courseId}/exercises/lessons/${lessonId}${search({}, sort)}`;

/** The latest attempt of a learner at a lesson, with the way back to the results of that lesson. */
export const takerLink = (courseId: string, lessonId: string, userId: string, sort: TakerSort) =>
  `/manage/courses/${courseId}/learners/${userId}${search({ lesson: lessonId, from: 'exercises' }, sort)}`;

/** Which results the page of a learner was opened from, or null. The opposite of `takerLink`. */
export function readTakerLink(params: URLSearchParams): { lessonId: string; sort: TakerSort } | null {
  const lessonId = params.get('lesson');
  if (params.get('from') !== 'exercises' || !lessonId || params.has('attempt')) return null;
  return { lessonId, sort: toTakerSort(params.get('sort')) };
}

const homeworkBase = (courseId: string) => `/manage/courses/${courseId}/exercises/homework`;
export const homeworkLink = (courseId: string, assignmentId: string) => `${homeworkBase(courseId)}/${assignmentId}`;
/** In the address of the quiz editor: opens it at the panel that takes questions from the course. */
export const MIX_PARAM = 'mix';
/** The questions of an assignment, on the page that also edits quizzes of lessons. */
export const homeworkQuizLink = (courseId: string, assignmentId: string, isMixing = false) =>
  `/manage/courses/${courseId}/homework/${assignmentId}/quiz${isMixing ? `?${MIX_PARAM}=1` : ''}`;
/** The saved quiz of a lesson on paper, outside the frame of the web. */
export const printLink = (courseId: string, lessonId: string) => `/manage/courses/${courseId}/lessons/${lessonId}/print`;
export const homeworkPrintLink = (courseId: string, assignmentId: string) =>
  `/manage/courses/${courseId}/homework/${assignmentId}/print`;
/** Instead of the id of a lesson in `assignLink`: questions taken from the quizzes of the course. */
export const MIXED_QUESTIONS = 'mix';
/** A new assignment, with the questions of this lesson. */
export const assignLink = (courseId: string, lessonId?: string) =>
  `/manage/courses/${courseId}/exercises/new${lessonId ? `?lesson=${lessonId}` : ''}`;

/** An attempt at an assignment, with the way back to its results. */
export const homeworkTakerLink = (courseId: string, assignmentId: string, userId: string, attemptId: string) =>
  `/manage/courses/${courseId}/learners/${userId}?${new URLSearchParams({ attempt: attemptId, from: 'homework', assignment: assignmentId })}`;

/** Which assignment the page of a learner was opened from, or null. The opposite of `homeworkTakerLink`. */
export const readHomeworkTakerLink = (params: URLSearchParams) =>
  params.get('from') === 'homework' && params.has('attempt') ? params.get('assignment') : null;

/** Most people wrong, then the bigger share of those who answered. Undefined when nobody is wrong anywhere. */
export function findHardest(questions: QuestionStats[]) {
  const isHarder = (a: QuestionStats, b: QuestionStats) =>
    a.wrongLearners > b.wrongLearners || (a.wrongLearners === b.wrongLearners && a.answeredLearners < b.answeredLearners);
  const hardest = questions.reduce<QuestionStats | undefined>((best, q) => (!best || isHarder(q, best) ? q : best), undefined);
  return hardest && hardest.wrongLearners > 0 ? hardest : undefined;
}
