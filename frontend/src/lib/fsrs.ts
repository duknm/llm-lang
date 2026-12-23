// LỊCH SỬ THAY ĐỔI
// 2026-12-23: giờ ôn không sớm hơn lần ôn trước khi đồng hồ thiết bị chạy chậm
// 2026-12-23: tạo file, nối thẻ ôn tập của API với ts-fsrs

/**
 * Bridge between the API's review cards and ts-fsrs, which computes the whole schedule.
 * The model is FSRS-6: switching to FSRS-7 needs a replay of the review logs, not just another version here.
 */
import { DefaultScheduler, Rating, State } from 'ts-fsrs';
import type { DefaultSchedulerCard } from 'ts-fsrs';
import type { ReviewCard, ReviewRating, ReviewState, SubmitReviewInput } from '@/types/api';

type FsrsCard = DefaultSchedulerCard<'FSRS-6'>;

const createScheduler = () => DefaultScheduler({ version: 'FSRS-6' });
export type Scheduler = Awaited<ReturnType<typeof createScheduler>>;

let scheduler: Promise<Scheduler> | undefined;

/** The model is loaded on first use, so other pages do not pay for it. */
export function getScheduler(): Promise<Scheduler> {
  scheduler ??= createScheduler().catch((error: unknown) => {
    scheduler = undefined; // e.g. offline: let the next call try again
    throw error;
  });
  return scheduler;
}

/** The four answers, in button order. */
export const RATINGS: readonly ReviewRating[] = ['Again', 'Hard', 'Good', 'Easy'];

const SCHEDULE_STATUS = {
  New: 'new',
  Learning: 'learning',
  Review: 'review',
  Relearning: 'learning',
} as const satisfies Record<ReviewState, FsrsCard['scheduleStatus']>;

const STATE_NAMES = Object.fromEntries(Object.entries(State).map(([name, value]) => [value, name])) as Record<
  FsrsCard['state'],
  ReviewState
>;

function toFsrsCard(card: ReviewCard): FsrsCard {
  return {
    cardId: card.id,
    state: State[card.state],
    scheduleStatus: SCHEDULE_STATUS[card.state],
    dueAt: new Date(card.dueAt),
    lastReviewAt: card.lastReviewAt ? new Date(card.lastReviewAt) : null,
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    reps: card.reps,
    lapses: card.lapses,
  };
}

/**
 * What each answer would lead to if given at `deviceNow`: the request to send, whose `dueAt` gives the interval.
 * A device clock behind the last review counts as "no time passed": ts-fsrs throws on negative elapsed days,
 * and the API rejects a review earlier than the previous one.
 */
export function previewReviews(
  scheduler: Scheduler,
  card: ReviewCard,
  deviceNow: Date
): Record<ReviewRating, SubmitReviewInput> {
  const fsrsCard = toFsrsCard(card);
  const now = new Date(Math.max(deviceNow.getTime(), fsrsCard.lastReviewAt?.getTime() ?? 0));
  const entries = RATINGS.map((rating) => {
    const next = scheduler.review({ card: fsrsCard, grade: Rating[rating], now }).card;
    const input: SubmitReviewInput = {
      rating,
      reviewedAt: now.toISOString(),
      state: STATE_NAMES[next.state],
      dueAt: next.dueAt.toISOString(),
      stability: next.stability,
      difficulty: next.difficulty,
      scheduledDays: next.scheduledDays,
      learningStep: next.learningStep,
      reps: next.reps,
      lapses: next.lapses,
    };
    return [rating, input] as const;
  });
  return Object.fromEntries(entries) as Record<ReviewRating, SubmitReviewInput>;
}

/** "10 phút", "14 giờ", "8 ngày", "2,5 tháng", "1,3 năm". */
export function formatInterval(from: Date, to: Date): string {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  const days = Math.round(minutes / 1440);
  if (days < 60) return `${days} ngày`;
  const oneDecimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  return days < 365 ? `${oneDecimal(days / 30)} tháng` : `${oneDecimal(days / 365)} năm`;
}
