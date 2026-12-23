// LỊCH SỬ THAY ĐỔI
// 2026-12-24: dòng ghi công nói rõ dữ liệu CC-CEDICT đã chỉnh sửa, thêm link chi tiết nguồn
// 2026-12-24: dòng ghi công thêm nguồn nghĩa tiếng Việt (CVDICT)
// 2026-12-24: màu theo vai trò cho bốn nút chấm; mèo khi trống và khi ôn xong; câu báo lỗi có icon
// 2026-12-24: tải lại nền bị lỗi thì giữ dữ liệu đang xem (danh sách bộ từ)
// 2026-12-23: mất kết nối khi chấm thẻ thì báo chưa chắc đã lưu
// 2026-12-23: lỗi khi lật hoặc chấm thẻ hiện thông báo tiếng Việt thay vì trắng trang
// 2026-12-23: tạo file, chọn bộ từ và ôn flashcard bằng ts-fsrs

import { Component, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Layers } from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { Cat } from '@/components/Cat';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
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
  Again: { label: 'Quên', className: 'bg-danger-fill hover:bg-danger-fill hover:brightness-90' },
  Hard: { label: 'Khó', className: 'bg-warning-fill hover:bg-warning-fill hover:brightness-90' },
  Good: { label: 'Được', className: 'bg-success-fill hover:bg-success-fill hover:brightness-90' },
  Easy: { label: 'Dễ', className: 'bg-info-fill hover:bg-info-fill hover:brightness-90' },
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
      <p role="alert" className="text-sm text-ink-soft">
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
      <div {...wordProps} className="space-y-2 text-ink">
        <p className="text-6xl font-semibold break-words">{word.text}</p>
        {word.textAlt && word.textAlt !== word.text && (
          <p className="text-3xl text-ink-muted break-words">{word.textAlt}</p>
        )}
      </div>

      {previews ? (
        <>
          <div className="space-y-3 border-t border-line pt-6">
            {word.reading && (
              <p className="text-2xl font-medium text-accent-text">{word.reading}</p>
            )}
            {word.meaningVi ? (
              <p className="text-lg text-ink">{word.meaningVi}</p>
            ) : (
              <ul lang="en" className="space-y-1 text-ink-soft">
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
        <p className="text-sm text-ink-soft">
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
        <p role="status" className="text-sm text-center text-ink-soft">
          {notice}
        </p>
      )}

      {submit.error && (
        <StatusText tone="danger" role="alert" className="justify-center">
          {submit.error instanceof ApiError || submit.error instanceof ConnectionError
            ? submit.error.message
            : 'Không lưu được kết quả. Vui lòng thử lại.'}
        </StatusText>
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
        <p className="py-16 text-center text-sm text-ink-muted">Đang tải thẻ ôn tập...</p>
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
          <p className="text-ink-soft">
            Thẻ tiếp theo đến hạn sau{' '}
            {formatInterval(now, new Date(due.data.cards.map((c) => c.dueAt).sort()[0]))}.
          </p>
          <Button variant="outline" size="sm" onClick={() => setNow(new Date())}>
            Kiểm tra lại
          </Button>
        </Card>
      ) : (
        <Card className="p-8 text-center space-y-2">
          <Cat pose="happy" className="mx-auto" />
          <p className="font-semibold text-ink">Bạn đã ôn hết thẻ hôm nay.</p>
          <p className="text-sm text-ink-muted">Hãy quay lại vào ngày mai để ôn tiếp.</p>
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
      <h1 className="text-2xl font-bold text-ink flex items-center gap-2">
        <Layers className="w-6 h-6 text-accent-text" />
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
          {shownLists?.length === 0 && <EmptyCard pose="sleepy">Chưa có bộ từ nào.</EmptyCard>}
          {start.error && (
            <StatusText tone="danger" role="alert">
              {getUserErrorMessage(start.error, 'Không thêm được từ mới. Vui lòng thử lại.')}
            </StatusText>
          )}
          {shownLists?.map((list) => (
            <Card key={list.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-accent-text">{list.languageName}</p>
                <h2 className="font-bold text-ink">{list.name}</h2>
                <p className="text-sm text-ink-muted">{list.description}</p>
                <p className="text-sm text-ink-soft">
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

      <p className="text-xs text-center text-ink-muted">
        Nghĩa tiếng Việt do LLMoon biên soạn với AI hỗ trợ, tham khảo{' '}
        <a href="https://github.com/ph0ngp/CVDICT" target="_blank" rel="noreferrer" className="underline">
          CVDICT
        </a>{' '}
        của Phong Phan. Chữ, pinyin và nghĩa tiếng Anh từ{' '}
        <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noreferrer" className="underline">
          CC-CEDICT
        </a>
        , đã chọn lọc và chỉnh sửa. Giấy phép:{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" className="underline">
          CC BY-SA 4.0
        </a>
        .{' '}
        <a
          href="https://github.com/duknm/llm-lang/blob/main/backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Chi tiết nguồn
        </a>
        .
      </p>
    </div>
  );
}
