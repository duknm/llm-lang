// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem (danh sách bộ từ)
// 2026-12-23: mất kết nối khi chấm thẻ thì báo chưa chắc đã lưu
// 2026-12-23: lỗi khi lật hoặc chấm thẻ hiện thông báo tiếng Việt thay vì trắng trang
// 2026-12-23: tạo file, chọn bộ từ và ôn flashcard bằng ts-fsrs

import { Component, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Layers } from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { Button, Card } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { formatInterval, getScheduler, previewReviews, RATINGS } from '@/lib/fsrs';
import type { Scheduler } from '@/lib/fsrs';
import { cn, localDay } from '@/lib/utils';
import type { DueCards, ReviewCard, ReviewRating, StartWordListResult, WordList } from '@/types/api';

/** Learning cards due this soon are shown right away instead of making the learner wait. */
const LEARN_AHEAD_MS = 20 * 60_000;
const MAX_MEANINGS = 5;

const RATING_BUTTONS: Record<ReviewRating, { label: string; className: string }> = {
  Again: { label: 'Quên', className: 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-700' },
  Hard: { label: 'Khó', className: 'bg-amber-700 hover:bg-amber-800 dark:bg-amber-700 dark:hover:bg-amber-800' },
  Good: { label: 'Được', className: 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-800' },
  Easy: { label: 'Dễ', className: 'bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-700' },
};

const isLearning = (card: ReviewCard) => card.state === 'Learning' || card.state === 'Relearning';

/**
 * Next card to show. Learning steps last minutes, so those cards wait for their time;
 * other cards are due "today" and can be reviewed at any hour.
 */
function pickCard(cards: ReviewCard[], now: Date): ReviewCard | undefined {
  const learning = cards.filter(isLearning).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const dueWithin = (ms: number) => learning.find((c) => new Date(c.dueAt).getTime() <= now.getTime() + ms);
  return (
    dueWithin(0) ??
    cards.find((c) => c.state === 'Review') ??
    cards.find((c) => c.state === 'New') ??
    dueWithin(LEARN_AHEAD_MS)
  );
}

function startMessage(result: StartWordListResult): string {
  if (result.addedCount > 0) return `Đã thêm ${result.addedCount} từ mới.`;
  if (result.remainingWords === 0) return 'Bạn đã thêm hết từ trong bộ này.';
  return `Hôm nay bạn đã thêm đủ ${result.dailyLimit} từ mới. Hãy quay lại vào ngày mai.`;
}

function ErrorCard({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <Card className="p-6 text-center space-y-3">
      <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">
        {getUserErrorMessage(error, fallback)}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Tải lại
      </Button>
    </Card>
  );
}

/** Keeps an unexpected error on one card from blanking the page. React only offers this through a class. */
class CardErrorBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorCard
        error={null}
        fallback="Không hiển thị được thẻ này. Vui lòng tải lại."
        onRetry={() => {
          this.setState({ failed: false });
          this.props.onRetry();
        }}
      />
    );
  }
}

function Flashcard({
  card,
  scheduler,
  isSaving,
  onRate,
}: {
  card: ReviewCard;
  scheduler: Scheduler;
  isSaving: boolean;
  onRate: (rating: ReviewRating) => void;
}) {
  const [flippedAt, setFlippedAt] = useState<Date | null>(null);
  const { word } = card;
  const wordProps = { lang: word.languageCode, dir: word.direction, style: { fontFamily: word.fontFamily } };
  // Computed once per flip, so nothing that happens while saving can take the card away.
  const previews = useMemo(() => flippedAt && previewReviews(scheduler, card, flippedAt), [scheduler, card, flippedAt]);

  return (
    <Card className="p-6 sm:p-10 text-center space-y-6">
      <div {...wordProps} className="space-y-2 text-slate-900 dark:text-white">
        <p className="text-6xl font-semibold break-words">{word.text}</p>
        {word.textAlt && word.textAlt !== word.text && (
          <p className="text-3xl text-slate-500 dark:text-slate-400 break-words">{word.textAlt}</p>
        )}
      </div>

      {previews ? (
        <>
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-6">
            {word.reading && (
              <p className="text-2xl font-medium text-indigo-600 dark:text-indigo-400">{word.reading}</p>
            )}
            {word.meaningVi ? (
              <p className="text-lg text-slate-800 dark:text-slate-200">{word.meaningVi}</p>
            ) : (
              <ul lang="en" className="space-y-1 text-slate-700 dark:text-slate-300">
                {word.meaningsEn.slice(0, MAX_MEANINGS).map((meaning) => (
                  <li key={meaning}>{meaning}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {RATINGS.map((rating) => (
              <Button
                key={rating}
                disabled={isSaving}
                onClick={() => onRate(rating)}
                className={cn('h-14 flex-col gap-0.5 text-white', RATING_BUTTONS[rating].className)}
              >
                <span className="font-semibold">{RATING_BUTTONS[rating].label}</span>
                <span className="text-xs">{formatInterval(new Date(previews[rating].reviewedAt), new Date(previews[rating].dueAt))}</span>
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Button size="lg" onClick={() => setFlippedAt(new Date())}>
          Lật thẻ
        </Button>
      )}
    </Card>
  );
}

function ReviewSession({ list, notice, onBack }: { list: WordList; notice: string | null; onBack: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Only moves on when a card is done, so the card on screen never changes by itself.
  const [now, setNow] = useState(() => new Date());
  const day = localDay(now);
  const dueKey = ['due-cards', user?.id, list.id, day.start.toISOString()];

  const scheduler = useQuery({ queryKey: ['fsrs-scheduler'], queryFn: getScheduler, staleTime: Infinity });
  const due = useQuery({
    queryKey: dueKey,
    queryFn: () => apiClient.getDueCards(list.id, day.end),
    staleTime: Infinity,
    refetchOnMount: 'always',
  });

  const reloadCards = async () => {
    await queryClient.invalidateQueries({ queryKey: dueKey });
    setNow(new Date());
  };

  const submit = useMutation({
    mutationFn: ({ card, rating, scheduler }: { card: ReviewCard; rating: ReviewRating; scheduler: Scheduler }) =>
      apiClient.submitReview(card.id, previewReviews(scheduler, card, new Date())[rating]),
    onSuccess: async (saved) => {
      let needsMore = false;
      queryClient.setQueryData<DueCards>(dueKey, (old) => {
        if (!old) return old;
        const others = old.cards.filter((c) => c.id !== saved.id);
        const stillDue = new Date(saved.dueAt) < day.end;
        const total = stillDue ? old.total : old.total - 1;
        const cards = stillDue ? [...others, saved] : others;
        needsMore = cards.length === 0 && total > 0;
        return { total, cards };
      });
      if (needsMore) await reloadCards();
      else setNow(new Date());
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) await reloadCards();
    },
  });

  const card = due.data && pickCard(due.data.cards, now);
  const loadError = due.error ?? scheduler.error;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="w-4 h-4" /> Chọn bộ khác
        </Button>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {list.name}
          {due.data && (
            <>
              {' · '}
              <strong>Còn {due.data.total} thẻ hôm nay</strong>
            </>
          )}
        </p>
      </div>

      {notice && (
        <p role="status" className="text-sm text-center text-slate-600 dark:text-slate-300">
          {notice}
        </p>
      )}

      {submit.error && (
        <p role="alert" className="text-sm text-center text-rose-600 dark:text-rose-400">
          {submit.error instanceof ApiError || submit.error instanceof ConnectionError
            ? submit.error.message
            : 'Không lưu được kết quả. Vui lòng thử lại.'}
        </p>
      )}

      {loadError ? (
        <ErrorCard
          error={loadError}
          fallback="Không tải được thẻ ôn tập."
          onRetry={() => {
            void due.refetch();
            void scheduler.refetch();
          }}
        />
      ) : !due.data || !scheduler.data ? (
        <p className="py-16 text-center text-sm text-slate-500">Đang tải thẻ ôn tập...</p>
      ) : card ? (
        <CardErrorBoundary key={`${card.id}-${card.reps}`} onRetry={() => void reloadCards()}>
          <Flashcard
            card={card}
            scheduler={scheduler.data}
            isSaving={submit.isPending}
            onRate={(rating) => submit.mutate({ card, rating, scheduler: scheduler.data })}
          />
        </CardErrorBoundary>
      ) : due.data.cards.length > 0 ? (
        <Card className="p-8 text-center space-y-3">
          <p className="text-slate-700 dark:text-slate-300">
            Thẻ tiếp theo đến hạn sau{' '}
            {formatInterval(now, new Date(due.data.cards.map((c) => c.dueAt).sort()[0]))}.
          </p>
          <Button variant="outline" size="sm" onClick={() => setNow(new Date())}>
            Kiểm tra lại
          </Button>
        </Card>
      ) : (
        <Card className="p-8 text-center space-y-2">
          <p className="font-semibold text-slate-900 dark:text-white">Bạn đã ôn hết thẻ hôm nay.</p>
          <p className="text-sm text-slate-500">Hãy quay lại vào ngày mai để ôn tiếp.</p>
        </Card>
      )}
    </div>
  );
}

export function ReviewPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<{ list: WordList; notice: string | null } | null>(null);
  const day = localDay(new Date());

  const lists = useQuery({
    queryKey: ['word-lists', user?.id, day.start.toISOString()],
    queryFn: () => apiClient.getWordLists(day.end),
  });
  const shownLists = shownData(lists);

  const start = useMutation({
    mutationFn: (list: WordList) => apiClient.startWordList(list.id, localDay(new Date()).start),
    onSuccess: (result, list) => setSelected({ list, notice: startMessage(result) }),
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Layers className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
        Ôn tập
      </h1>

      {selected ? (
        <ReviewSession
          list={selected.list}
          notice={selected.notice}
          onBack={() => {
            setSelected(null);
            void queryClient.invalidateQueries({ queryKey: ['word-lists'] });
          }}
        />
      ) : (
        <>
          <QueryStatus query={lists} loading="Đang tải bộ từ..." fallback="Không tải được bộ từ." />
          {shownLists?.length === 0 && (
            <Card className="p-8 text-center text-sm text-slate-500">Chưa có bộ từ nào.</Card>
          )}
          {start.error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {getUserErrorMessage(start.error, 'Không thêm được từ mới. Vui lòng thử lại.')}
            </p>
          )}
          {shownLists?.map((list) => (
            <Card key={list.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">{list.languageName}</p>
                <h2 className="font-bold text-slate-900 dark:text-white">{list.name}</h2>
                <p className="text-sm text-slate-500">{list.description}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Đã học {list.startedCount}/{list.wordCount} từ · <strong>{list.dueCount} thẻ đến hạn hôm nay</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {list.dueCount > 0 && (
                  <Button onClick={() => setSelected({ list, notice: null })}>Ôn ngay</Button>
                )}
                {list.startedCount < list.wordCount && (
                  <Button
                    variant={list.dueCount > 0 ? 'outline' : 'primary'}
                    disabled={start.isPending}
                    onClick={() => start.mutate(list)}
                  >
                    {list.startedCount === 0 ? 'Bắt đầu học' : 'Thêm từ mới'}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </>
      )}

      <p className="text-xs text-center text-slate-500">
        Nghĩa tiếng Anh từ{' '}
        <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noreferrer" className="underline">
          CC-CEDICT
        </a>{' '}
        (
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" className="underline">
          CC BY-SA 4.0
        </a>
        ).
      </p>
    </div>
  );
}
