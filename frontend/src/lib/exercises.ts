// LỊCH SỬ THAY ĐỔI
// 2026-12-29: NO_EXERCISE_FILTER cho nút Xóa bộ lọc
// 2026-12-29: tạo file, phần dùng chung của tab Bài tập: tải dữ liệu, bộ lọc, thứ tự người làm và đường dẫn sang bài làm của họ

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { searchText } from '@/lib/utils';
import type { CourseQuizSummary, QuestionStats, QuizLearner } from '@/types/api';

export const useCourseQuizzes = (courseId: string) =>
  useQuery({ queryKey: ['manage-course-quizzes', courseId], queryFn: () => apiClient.getCourseQuizzes(courseId) });

export const useCourseQuiz = (courseId: string, lessonId: string | undefined) =>
  useQuery({
    queryKey: ['manage-course-quiz', courseId, lessonId],
    queryFn: () => apiClient.getCourseQuiz(courseId, lessonId!),
    enabled: lessonId !== undefined,
  });

export const EXERCISE_STATES = { taken: 'Đã có người làm', untaken: 'Chưa ai làm' };

export interface ExerciseFilter {
  text: string;
  /** Empty means any. */
  state: keyof typeof EXERCISE_STATES | '';
}

export const NO_EXERCISE_FILTER: ExerciseFilter = { text: '', state: '' };

/** An address can be typed by hand: what is not known does not filter. */
export function readExerciseFilter(params: URLSearchParams): ExerciseFilter {
  const state = params.get('state');
  return { text: params.get('q') ?? '', state: state === 'taken' || state === 'untaken' ? state : '' };
}

/** For the address, without what is empty. */
export const exerciseFilterParams = ({ text, state }: ExerciseFilter) => ({ ...(text && { q: text }), ...(state && { state }) });

export function filterExercises(quizzes: CourseQuizSummary[], { text, state }: ExerciseFilter) {
  const wanted = searchText(text.trim());
  return quizzes.filter(
    (quiz) => (!state || (state === 'taken') === quiz.attemptedLearners > 0) && searchText(quiz.title).includes(wanted)
  );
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

/** Most people wrong, then the bigger share of those who answered. Undefined when nobody is wrong anywhere. */
export function findHardest(questions: QuestionStats[]) {
  const isHarder = (a: QuestionStats, b: QuestionStats) =>
    a.wrongLearners > b.wrongLearners || (a.wrongLearners === b.wrongLearners && a.answeredLearners < b.answeredLearners);
  const hardest = questions.reduce<QuestionStats | undefined>((best, q) => (!best || isHarder(q, best) ? q : best), undefined);
  return hardest && hardest.wrongLearners > 0 ? hardest : undefined;
}
