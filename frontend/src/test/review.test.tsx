// LỊCH SỬ THAY ĐỔI
// 2026-12-24: test dòng ghi công nói rõ dữ liệu đã chỉnh sửa và có link chi tiết nguồn
// 2026-12-24: thêm test thiếu nghĩa tiếng Việt và dòng ghi công
// 2026-12-24: ca lỗi tải bộ từ dùng 429 (404 thì không có nút Tải lại)
// 2026-12-23: thêm test đồng hồ thiết bị chạy chậm và lỗi bất ngờ khi lật, chấm thẻ
// 2026-12-23: tạo file, luồng ôn tập với fetch giả và ts-fsrs thật

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { setStoredToken } from '@/api/client';
import { formatInterval, getScheduler, previewReviews, RATINGS } from '@/lib/fsrs';
import { localDay } from '@/lib/utils';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRequest } from '@/test/fakeApi';
import type { ReviewCard, ReviewWord, SubmitReviewInput, User, WordList } from '@/types/api';

/** App keeps one query cache for the whole file, keyed by user: a new user per test means a clean cache. */
const createLearner = (): User => ({
  id: crypto.randomUUID(),
  email: 'learner@example.test',
  displayName: 'Moi',
  role: 'Learner',
  createdAt: '2026-01-01T00:00:00Z',
});

const list: WordList = {
  id: 'list-1',
  code: 'hsk3-2026-1',
  languageCode: 'zh',
  languageName: 'Tiếng Trung',
  name: 'HSK 3.0 cấp 1',
  description: 'Từ vựng cấp 1',
  wordCount: 294,
  startedCount: 1,
  dueCount: 1,
};

function newCard(id: string, word: Partial<ReviewWord> = {}): ReviewCard {
  return {
    id,
    state: 'New',
    dueAt: new Date(Date.now() - 60_000).toISOString(),
    lastReviewAt: null,
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningStep: 0,
    reps: 0,
    lapses: 0,
    word: {
      id: `w-${id}`,
      languageCode: 'zh',
      direction: 'ltr',
      fontFamily: 'sans-serif',
      text: '爱',
      textAlt: '愛',
      reading: 'ài',
      meaningVi: null,
      meaningsEn: ['to love'],
      ...word,
    },
  };
}

/** Answers like the backend: the stored card is the state that was sent. */
const saveReview = (card: ReviewCard) => (req: FakeRequest) => {
  const { rating: _rating, reviewedAt, ...state } = req.body as SubmitReviewInput;
  return { ...card, ...state, lastReviewAt: reviewedAt };
};

async function openSession(cards: ReviewCard[], routes: Record<string, unknown> = {}) {
  setStoredToken('jwt-learner');
  const calls = fakeApi({
    'GET /api/auth/me': createLearner(),
    'GET /api/word-lists': [list],
    'GET /api/review-cards/due': { total: cards.length, cards },
    ...routes,
  });
  window.history.pushState({}, '', '/review');
  render(<App />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Ôn ngay' }));
  return { user, calls };
}

describe('review page', () => {
  beforeEach(() => window.history.pushState({}, '', '/'));
  afterEach(() => vi.restoreAllMocks());

  it('shows both written forms, then the reading, the meaning and the four FSRS intervals after flipping', async () => {
    const { user } = await openSession([newCard('c1')]);

    expect(await screen.findByText('爱')).toBeInTheDocument();
    expect(screen.getByText('愛')).toBeInTheDocument();
    expect(screen.queryByText('ài')).not.toBeInTheDocument();
    expect(screen.queryByText('to love')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quên/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lật thẻ' }));

    expect(screen.getByText('ài')).toBeInTheDocument();
    expect(screen.getByText('to love')).toBeInTheDocument();
    // FSRS-6 with the default learning steps (1 and 10 minutes).
    expect(screen.getByRole('button', { name: /Quên\s*1 phút/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Khó\s*6 phút/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Được\s*10 phút/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Dễ\s*8 ngày/ })).toBeEnabled();
  });

  it.each([null, '你'])('hides the second form when it is %s', async (textAlt) => {
    await openSession([newCard('c1', { text: '你', textAlt })]);

    expect(await screen.findAllByText('你')).toHaveLength(1);
  });

  it('prefers the Vietnamese meaning', async () => {
    const { user } = await openSession([newCard('c1', { meaningVi: 'yêu' })]);

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));

    expect(screen.getByText('yêu')).toBeInTheDocument();
    expect(screen.queryByText('to love')).not.toBeInTheDocument();
  });

  it.each([null, ''])('falls back to the English meanings when the Vietnamese one is %j', async (meaningVi) => {
    const { user } = await openSession([newCard('c1', { meaningVi, meaningsEn: ['to love', 'affection'] })]);

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));

    expect(screen.getByText('to love')).toBeInTheDocument();
    expect(screen.getByText('affection')).toBeInTheDocument();
  });

  it('credits the sources of both meanings and links their license', async () => {
    await openSession([newCard('c1')]);

    const link = (name: string) => screen.getByRole('link', { name });
    expect(link('CVDICT')).toHaveAttribute('href', 'https://github.com/ph0ngp/CVDICT');
    expect(link('CC-CEDICT')).toHaveAttribute('href', 'https://www.mdbg.net/chinese/dictionary?page=cc-cedict');
    expect(link('CC BY-SA 4.0')).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
    expect(link('Chi tiết nguồn')).toHaveAttribute(
      'href',
      'https://github.com/duknm/llm-lang/blob/main/backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md'
    );
    expect(link('CVDICT').parentElement).toHaveTextContent(
      'Nghĩa tiếng Việt do LLMoon biên soạn với AI hỗ trợ, tham khảo CVDICT của Phong Phan. ' +
        'Chữ, pinyin và nghĩa tiếng Anh từ CC-CEDICT, đã chọn lọc và chỉnh sửa. Giấy phép: CC BY-SA 4.0. Chi tiết nguồn.'
    );
  });

  it('sends the state computed by ts-fsrs and finishes when no card is left today', async () => {
    const card = newCard('c1');
    const { user, calls } = await openSession([card], { 'POST /api/review-cards/c1/reviews': saveReview(card) });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();
    expect(screen.getByText('Còn 0 thẻ hôm nay')).toBeInTheDocument();
    const body = calls.find((c) => c.method === 'POST')?.body as SubmitReviewInput;
    expect(body).toMatchObject({ rating: 'Easy', state: 'Review', reps: 1, lapses: 0, scheduledDays: 8, difficulty: 1 });
    expect(body.stability).toBeCloseTo(8.2956, 4);
    expect(new Date(body.dueAt).getTime() - new Date(body.reviewedAt).getTime()).toBe(8 * 86_400_000);
  });

  it('shows the other cards first, then repeats a forgotten card in the same session', async () => {
    const first = newCard('c1');
    const second = newCard('c2', { text: '八', textAlt: null });
    const { user } = await openSession([first, second], {
      'POST /api/review-cards/c1/reviews': saveReview(first),
      'POST /api/review-cards/c2/reviews': saveReview(second),
    });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: /Quên/ }));

    expect(await screen.findByText('八')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByText('爱')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lật thẻ' })).toBeInTheDocument();
    expect(screen.getByText('Còn 1 thẻ hôm nay')).toBeInTheDocument();
  });

  it('keeps the card and lets the learner retry when saving fails', async () => {
    const card = newCard('c1');
    let attempts = 0;
    const { user } = await openSession([card], {
      'POST /api/review-cards/c1/reviews': (req: FakeRequest) => {
        attempts += 1;
        return attempts === 1
          ? new Response(JSON.stringify({ title: 'Lỗi hệ thống', status: 500, detail: 'Đã có lỗi xảy ra.' }), { status: 500 })
          : saveReview(card)(req);
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Đã có lỗi xảy ra.');
    expect(screen.getByText('爱')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Dễ/ }));
    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reloads the cards when the card was already reviewed elsewhere (409)', async () => {
    const detail = 'Thẻ này vừa được ôn ở nơi khác. Vui lòng tải lại danh sách.';
    let loads = 0;
    const { user } = await openSession([], {
      'GET /api/review-cards/due': () => {
        loads += 1;
        return loads === 1 ? { total: 1, cards: [newCard('c1')] } : { total: 0, cards: [] };
      },
      'POST /api/review-cards/c1/reviews': () =>
        new Response(JSON.stringify({ title: 'Dữ liệu bị trùng', status: 409, detail }), { status: 409 }),
    });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: /Được/ }));

    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(detail);
  });

  it('reviews a card whose last review is ahead of the device clock', async () => {
    const lastReviewAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const card: ReviewCard = {
      ...newCard('c1'), state: 'Review', lastReviewAt, stability: 8.2956, difficulty: 1, scheduledDays: 8, reps: 1,
    };
    const { user, calls } = await openSession([card], { 'POST /api/review-cards/c1/reviews': saveReview(card) });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    // The interval counts from the review time that is sent, not from the slow device clock.
    expect(screen.getByRole('button', { name: /Quên\s*10 phút/ })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByText('Bạn đã ôn hết thẻ hôm nay.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ reviewedAt: lastReviewAt, reps: 2 });
  });

  it('shows a Vietnamese message instead of a blank page when a card cannot be flipped', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = newCard('c1', { meaningsEn: null as unknown as string[] });
    let loads = 0;
    const { user } = await openSession([], {
      'GET /api/review-cards/due': () => {
        loads += 1;
        return { total: 1, cards: [loads === 1 ? broken : newCard('c1')] };
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không hiển thị được thẻ này. Vui lòng tải lại.');
    expect(screen.getByRole('button', { name: 'Chọn bộ khác' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tải lại' }));
    await waitFor(() => expect(loads).toBe(2));
    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    expect(await screen.findByText('to love')).toBeInTheDocument();
  });

  it('keeps the card and shows a Vietnamese message when the answer cannot be computed', async () => {
    const { user, calls } = await openSession([newCard('c1')]);
    await user.click(await screen.findByRole('button', { name: 'Lật thẻ' }));
    vi.spyOn(await getScheduler(), 'review').mockImplementation(() => {
      throw new Error('SRSSchemaError');
    });

    await user.click(screen.getByRole('button', { name: /Dễ/ }));

    expect(await screen.findByText('Không lưu được kết quả. Vui lòng thử lại.')).toBeInTheDocument();
    expect(screen.queryByText(/SRSSchemaError/)).not.toBeInTheDocument();
    expect(screen.getByText('爱')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('starts a list with the local day start and explains the daily limit', async () => {
    setStoredToken('jwt-learner');
    const calls = fakeApi({
      'GET /api/auth/me': createLearner(),
      'GET /api/word-lists': [{ ...list, startedCount: 0, dueCount: 0 }],
      'POST /api/word-lists/list-1/start': { addedCount: 0, newCardsToday: 10, dailyLimit: 10, remainingWords: 284 },
      'GET /api/review-cards/due': { total: 0, cards: [] },
    });
    window.history.pushState({}, '', '/review');
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Bắt đầu học' }));

    expect(await screen.findByText(/Hôm nay bạn đã thêm đủ 10 từ mới/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ dayStart: localDay(new Date()).start.toISOString() });
  });

  it('shows an error with a retry button when the lists cannot be loaded', async () => {
    setStoredToken('jwt-learner');
    fakeApi({
      'GET /api/auth/me': createLearner(),
      'GET /api/word-lists': () => new Response(JSON.stringify({ detail: 'Quá nhiều yêu cầu.' }), { status: 429 }),
    });
    window.history.pushState({}, '', '/review');
    render(<App />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument());
  });
});

describe('scheduling helpers', () => {
  it('counts a lapse and goes back to Relearning when a known card is forgotten', async () => {
    const now = new Date('2026-12-23T03:00:00Z');
    const card: ReviewCard = {
      ...newCard('c1'),
      state: 'Review',
      dueAt: '2026-12-23T01:00:00Z',
      lastReviewAt: '2026-12-15T01:00:00Z',
      stability: 8.2956,
      difficulty: 1,
      scheduledDays: 8,
      reps: 1,
    };
    const previews = previewReviews(await getScheduler(), card, now);

    expect(previews.Again).toMatchObject({ state: 'Relearning', reps: 2, lapses: 1 });
    expect(previews.Good).toMatchObject({ state: 'Review', reps: 2, lapses: 0 });
    const due = RATINGS.map((rating) => new Date(previews[rating].dueAt).getTime());
    expect(due).toEqual([...due].sort((a, b) => a - b));
  });

  it.each([1, 86_400_000, 40 * 86_400_000])('treats a device clock %d ms behind the last review as no time passed', async (behind) => {
    const lastReviewAt = '2026-12-23T00:00:00.000Z';
    const card: ReviewCard = {
      ...newCard('c1'), state: 'Review', lastReviewAt, stability: 8.2956, difficulty: 1, scheduledDays: 8, reps: 1,
    };
    const scheduler = await getScheduler();
    const last = new Date(lastReviewAt);

    const previews = previewReviews(scheduler, card, new Date(last.getTime() - behind));

    expect(previews).toEqual(previewReviews(scheduler, card, last));
    expect(previews.Good.reviewedAt).toBe(lastReviewAt);
  });

  it('formats intervals in Vietnamese', () => {
    const from = new Date('2026-12-23T00:00:00Z');
    const after = (minutes: number) => formatInterval(from, new Date(from.getTime() + minutes * 60_000));
    expect([1, 5.5, 60, 1440, 1440 * 8, 1440 * 75, 1440 * 730].map(after)).toEqual([
      '1 phút', '6 phút', '1 giờ', '1 ngày', '8 ngày', '2,5 tháng', '2 năm',
    ]);
  });

  it('uses local midnight for the day boundaries', () => {
    const { start, end } = localDay(new Date(2026, 11, 31, 23, 59));
    expect(start).toEqual(new Date(2026, 11, 31));
    expect(end).toEqual(new Date(2027, 0, 1));
  });
});
