// LỊCH SỬ THAY ĐỔI
// 2026-12-31: nộp bài về nhà thì làm mới Sổ câu sai; thêm fillsMistakeBook
// 2026-12-30: mọi mốc giờ của API đổi sang giờ máy bằng serverNow (deviceTime), không so thẳng với đồng hồ của máy
// 2026-12-29: tạo file, bài về nhà của người học: tải dữ liệu, chữ về hạn nộp, tải lại đúng lúc đến hạn, nguồn quiz

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { QueryClient, UseQueryResult } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { readQuizDraft } from '@/lib/quizDraft';
import type { QuizClosing, QuizSource } from '@/lib/quizSource';
import type { MyAssignment } from '@/types/api';

/** Like the API: until then everything is still in time, and answers stay hidden. */
export const GRACE_MS = 2 * 60_000;

export const useMyAssignments = (enabled = true) =>
  useQuery({ queryKey: ['my-assignments'], queryFn: () => apiClient.getMyAssignments(), enabled });

export const useMyAssignment = (id: string, enabled = true) =>
  useQuery({ queryKey: ['my-assignment', id], queryFn: () => apiClient.getMyAssignment(id), enabled });

/** After submitting. Homework changes nothing about the progress in a course, only the book of mistakes. */
export function refreshMyAssignments(queryClient: QueryClient) {
  for (const key of ['my-assignments', 'my-assignment', 'my-assignment-result', 'mistakes', 'mistakes-summary']) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

// Which rules apply is the business of the API: these only read its answer.
export const isToDo = ({ latest, refusalCode }: MyAssignment) => latest === null && refusalCode === null;
export const isMissed = ({ latest, refusalCode }: MyAssignment) => latest === null && refusalCode !== null;

const DAY_MINUTES = 24 * 60;

/** "2 ngày", "1 ngày 5 giờ", "3 giờ", "1 giờ 20 phút", "5 phút". */
export function durationText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const [size, unit, smallSize, smallUnit] =
    minutes >= DAY_MINUTES ? [DAY_MINUTES, 'ngày', 60, 'giờ'] as const : [60, 'giờ', 1, 'phút'] as const;
  const count = Math.floor(minutes / size);
  const rest = Math.floor((minutes % size) / smallSize);
  if (count === 0) return `${minutes} phút`;
  return count === 1 && rest > 0 ? `1 ${unit} ${rest} ${smallUnit}` : `${count} ${unit}`;
}

const two = (value: number) => String(value).padStart(2, '0');
const clockText = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;
const weekdayText = (date: Date) => new Intl.DateTimeFormat('vi-VN', { weekday: 'long' }).format(date);

/** "21:00 Thứ Năm, 31/12", in the time of this device. */
export function formatDue(iso: string): string {
  const date = new Date(iso);
  const year = date.getFullYear() === new Date().getFullYear() ? '' : `/${date.getFullYear()}`;
  return `${clockText(date)} ${weekdayText(date)}, ${date.getDate()}/${date.getMonth() + 1}${year}`;
}

/** For a small space: the day of the week is enough when there is only one it can be. */
function shortDue({ dueAt, serverNow }: MyAssignment): string {
  const date = new Date(dueAt);
  const isThisWeek = date.getTime() - Date.parse(serverNow) < 6 * DAY_MINUTES * 60_000;
  return `${clockText(date)} ${isThisWeek ? weekdayText(date) : `${date.getDate()}/${date.getMonth() + 1}`}`;
}

/**
 * What the clock of this device, which may be hours off, will show at a moment that the API has named. Compare no time of
 * the API with `Date.now()` without this. `loadedAt`: when the answer with this `serverNow` arrived.
 */
export const deviceTime = (iso: string, { serverNow }: Pick<MyAssignment, 'serverNow'>, loadedAt: number) =>
  Date.parse(iso) + (loadedAt - Date.parse(serverNow));

/** Of an assignment that is still to do. */
export function dueNote(assignment: MyAssignment, loadedAt: number, now: number) {
  // `now` is up to 30 seconds old, and must not be older than what the API said.
  const left = deviceTime(assignment.dueAt, assignment, loadedAt) - Math.max(now, loadedAt);
  if (assignment.status === 'Overdue') return { text: 'Quá hạn, vẫn nộp được', isUrgent: true };
  if (left <= 0) return { text: 'Đã đến hạn', isUrgent: true };
  return { text: `Còn ${durationText(left)}`, isUrgent: left <= DAY_MINUTES * 60_000 };
}

/** Makes "Còn 2 giờ" go on while the page stays open. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return now;
}

/** The API works out what is allowed when it is asked. These are the moments at which that changes. */
export const changesOf = (assignment: MyAssignment, loadedAt: number) => {
  const due = deviceTime(assignment.dueAt, assignment, loadedAt);
  return [due, due + GRACE_MS];
};

/** setTimeout cannot wait longer than this, about 24 days. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Loads the data again once at each of `times` that it does not know of yet. Never in between. */
export function useReloadAt(query: Pick<UseQueryResult<unknown>, 'dataUpdatedAt' | 'refetch'>, times: number[]) {
  const next = Math.min(...times.filter((time) => time > query.dataUpdatedAt));
  useEffect(() => {
    // A second later, so that it is over for the server too.
    const wait = next + 1000 - Date.now();
    if (wait > MAX_TIMEOUT_MS) return;
    const timer = setTimeout(() => void query.refetch(), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [next]);
}

/** See `QuizSource.id`. */
export const assignmentQuizId = (id: string) => `hw_${id}`;

/** The answer got lost, but not the attempt: its draft must not be offered again. */
export const hasArrived = (draftKey: string, { latest }: MyAssignment) =>
  Boolean(latest?.clientId) && readQuizDraft(draftKey)?.code === latest!.clientId;

/** What the due time does to an attempt under way. Only changes when the due time does, not with every loading. */
export function useClosing(assignment: MyAssignment, loadedAt: number): QuizClosing | null {
  const { closesInSeconds, dueAt } = assignment;
  const last = useRef<number | null>(null);
  const at = closesInSeconds === null ? null : loadedAt + closesInSeconds * 1000;
  if (at === null || last.current === null || Math.abs(at - last.current) > 5000) last.current = at;
  return last.current === null ? null : { at: last.current, dueAt: Date.parse(dueAt), text: `Hạn nộp ${shortDue(assignment)}` };
}

/** The due time comes before the time limit would be over: said before the clock starts. */
export function cutNote(assignment: MyAssignment): string | undefined {
  const { closesInSeconds, timeLimitMinutes } = assignment;
  if (!closesInSeconds || timeLimitMinutes === null || closesInSeconds >= timeLimitMinutes * 60) return undefined;
  return `Còn chưa tới ${timeLimitMinutes} phút là đến hạn nộp. Đồng hồ sẽ dừng lúc ${shortDue(assignment)} và bài được tự nộp.`;
}

export const assignmentQuizSource = (
  assignment: MyAssignment,
  closing: QuizClosing | null,
  /** What the API says about the assignment is from before the last attempt. */
  isOutdated: boolean
): QuizSource => ({
  id: assignmentQuizId(assignment.id),
  title: assignment.title,
  heading: 'Bài tập về nhà',
  load: () => apiClient.getMyAssignmentQuiz(assignment.id),
  submit: (answers, clientId) => apiClient.submitMyAssignment(assignment.id, answers, clientId),
  closing,
  startNote: cutNote(assignment),
  keepsDraftWhenGone: true,
  canRestart: !isOutdated && canStart(assignment),
  fillsMistakeBook: true,
  backLabel: 'Về bài tập',
  next: null,
});

/** Not in the two minutes after the due time either: they are for sending what is done. */
export const canStart = ({ refusalCode, closesInSeconds }: MyAssignment) => refusalCode === null && closesInSeconds !== 0;
