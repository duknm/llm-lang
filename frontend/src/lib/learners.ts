// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, cách sắp xếp và tóm tắt người học của lớp (tách từ ClassProgressPage), để trang một người học đi theo đúng thứ tự của bảng

import type { CourseLearnerProgress } from '@/types/api';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const weakCount = (learner: CourseLearnerProgress) => learner.weakWordCount + learner.weakQuestionCount;
/** Someone who never started counts as away the longest. */
const lastActive = (learner: CourseLearnerProgress) => (learner.lastActivityAt ? Date.parse(learner.lastActivityAt) : 0);

export const LEARNER_SORTS: Record<
  string,
  { label: string; compare: (a: CourseLearnerProgress, b: CourseLearnerProgress) => number }
> = {
  idle: { label: 'Lâu không học nhất', compare: (a, b) => lastActive(a) - lastActive(b) },
  weak: { label: 'Còn yếu nhiều nhất', compare: (a, b) => weakCount(b) - weakCount(a) },
  progress: { label: 'Tiến độ thấp nhất', compare: (a, b) => a.progressPercent - b.progressPercent },
  name: { label: 'Tên', compare: (a, b) => a.displayName.localeCompare(b.displayName, 'vi') },
};
const DEFAULT_SORT = 'idle';

/** Of the address. Anything unknown is the default. */
export const toLearnerSort = (text: string | null) =>
  text !== null && Object.keys(LEARNER_SORTS).includes(text) ? text : DEFAULT_SORT;

/** For links between the class, a learner and an attempt, which all follow the same order. */
export function learnerSearch(sort: string, params: Record<string, string> = {}): string {
  const search = new URLSearchParams({ ...(sort !== DEFAULT_SORT && { sort }), ...params }).toString();
  return search && `?${search}`;
}

export const sortLearners = (learners: CourseLearnerProgress[], sort: string) =>
  [...learners].sort(LEARNER_SORTS[sort].compare);

export function weakLabel(learner: CourseLearnerProgress): string {
  const parts = [
    learner.weakWordCount > 0 && `${learner.weakWordCount} từ`,
    learner.weakQuestionCount > 0 && `${learner.weakQuestionCount} câu hỏi`,
  ].filter(Boolean);
  return parts.join(', ');
}

/** Everyone is in one of the three. */
export function countActivity(learners: CourseLearnerProgress[], now: number) {
  const notStarted = learners.filter((learner) => !learner.lastActivityAt).length;
  const active = learners.filter((learner) => lastActive(learner) >= now - WEEK_MS).length;
  return { active, away: learners.length - notStarted - active, notStarted };
}
