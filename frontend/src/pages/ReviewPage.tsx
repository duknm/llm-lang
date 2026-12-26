// LỊCH SỬ THAY ĐỔI
// 2026-12-26: thẻ hiện dạng chữ người học chọn; dạng thứ hai có lang và font riêng
// 2026-12-24: mỗi lần vào phiên ôn đều tải thẻ mới, mất mạng thì báo lỗi; câu báo thẻ không còn tách theo nguồn đang ôn
// 2026-12-24: thêm mục Từ trong khóa học, ví dụ và nút nghe ở mặt sau thẻ; thẻ không còn thì tải lại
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
import { ArrowLeft, Layers, Volume2 } from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage, isEndpointUnavailableError } from '@/api/client';
import { Cat } from '@/components/Cat';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Card } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { formatInterval, getScheduler, previewReviews, RATINGS } from '@/lib/fsrs';
import type { Scheduler } from '@/lib/fsrs';
import { speak, useVoice } from '@/lib/speech';
import { cn, languageTextProps, localDay } from '@/lib/utils';
import { shownForms, textAltLanguage } from '@/lib/wordForms';
import type { DueCards, ReviewCard, ReviewRating, ReviewWord, StartWordListResult, WordForm, WordList } from '@/types/api';

/** Learning cards due this soon are shown right away instead of making the learner wait. */
const LEARN_AHEAD_MS = 20 * 60_000;
const MAX_MEANINGS = 5;

const RATING_BUTTONS: Record<ReviewRating, { label: string; className: string }> = {
  Again: { label: 'Quên', className: 'bg-danger-fill hover:bg-danger-fill hover:brightness-90' },
  Hard: { label: 'Khó', className: 'bg-warning-fill hover:bg-warning-fill hover:brightness-90' },
  Good: { label: 'Được', className: 'bg-success-fill hover:bg-success-fill hover:brightness-90' },
  Easy: { label: 'Dễ', className: 'bg-info-fill hover:bg-info-fill hover:brightness-90' },
};

/** What a session reviews: a word list, or the lesson words of a course. */
type ReviewSource = { name: string; filter: { wordListId: string } | { courseId: string } };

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

const isCourse = (source: ReviewSource) => 'courseId' in source.filter;

function submitErrorMessage(error: Error, source: ReviewSource): string {
  if (isEndpointUnavailableError(error)) {
    return isCourse(source)
      ? 'Thẻ này không còn nữa: từ đã bị xóa khỏi bài học, hoặc bạn không còn mở được khóa học.'
      : 'Thẻ này không còn nữa.';
  }
  return error instanceof ApiError || error instanceof ConnectionError
    ? error.message
    : 'Không lưu được kết quả. Vui lòng thử lại.';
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

/** The reading with a button that reads the word aloud. An older API sends no `ttsLocale`: then there is no button. */
function ReadingLine({
  word,
  shownText,
  voice,
}: {
  word: ReviewWord;
  /** The word as the learner sees it. The voice always reads `word.text`. */
  shownText: string;
  voice: SpeechSynthesisVoice | null | undefined;
}) {
  const [failed, setFailed] = useState(false);
  const canListen = Boolean(word.ttsLocale) && voice !== null && !failed;

  return (
    <>
      <div className="flex items-center justify-center gap-2">
        {word.reading && (
          <p className="min-w-0 text-2xl font-medium text-accent-text [overflow-wrap:anywhere]">{word.reading}</p>
        )}
        {canListen && (
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-11 shrink-0 px-0"
            aria-label={`Nghe ${shownText}`}
            disabled={!voice}
            onClick={() => voice && speak(word.text, voice, () => setFailed(true))}
          >
            <Volume2 className="w-5 h-5" />
          </Button>
        )}
      </div>
      {word.ttsLocale && !canListen && (
        <StatusText tone="warning" role="status" className="justify-center">
          {failed
            ? 'Không phát được âm thanh trên thiết bị này.'
            : `Thiết bị này không có giọng đọc phù hợp (${word.ttsLocale}).`}
        </StatusText>
      )}
    </>
  );
}

/** Mounted again for every card, which also stops the voice of the previous one (see `useVoice`). */
function Flashcard({
  card,
  wordForm,
  scheduler,
  isSaving,
  onRate,
}: {
  card: ReviewCard;
  wordForm: WordForm | undefined;
  scheduler: Scheduler;
  isSaving: boolean;
  onRate: (rating: ReviewRating) => void;
}) {
  const [flippedAt, setFlippedAt] = useState<Date | null>(null);
  const { word } = card;
  const language = { ...word, code: word.languageCode };
  const forms = shownForms(word, wordForm);
  // Asked for before flipping, so the button is ready by then.
  const voice = useVoice(word.ttsLocale);
  // Computed once per flip, so nothing that happens while saving can take the card away.
  const previews = useMemo(() => flippedAt && previewReviews(scheduler, card, flippedAt), [scheduler, card, flippedAt]);

  return (
    <Card className="p-6 sm:p-10 text-center space-y-6">
      <div className="space-y-2 text-ink">
        {forms.map(({ text, isAlt }, position) => {
          const { code, direction, fontFamily } = isAlt ? textAltLanguage(language) : language;
          return (
            <p
              key={position}
              lang={code}
              dir={direction}
              style={{ fontFamily }}
              className={cn('break-words', position === 0 ? 'text-6xl font-semibold' : 'text-3xl text-ink-muted')}
            >
              {text}
            </p>
          );
        })}
      </div>

      {previews ? (
        <>
          <div className="space-y-3 border-t border-line pt-6">
            <ReadingLine word={word} shownText={forms[0].text} voice={voice} />
            {word.meaningVi ? (
              <p className="text-lg text-ink">{word.meaningVi}</p>
            ) : (
              <ul lang="en" className="space-y-1 text-ink-soft">
                {word.meaningsEn.slice(0, MAX_MEANINGS).map((meaning) => (
                  <li key={meaning}>{meaning}</li>
                ))}
              </ul>
            )}
            {word.example && (
              <p {...languageTextProps(language)} className="text-ink-soft [overflow-wrap:anywhere]">
                {word.example}
              </p>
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

function ReviewSession({ source, notice, onBack }: { source: ReviewSource; notice: string | null; onBack: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Only moves on when a card is done, so the card on screen never changes by itself.
  const [now, setNow] = useState(() => new Date());
  const day = localDay(now);
  // A key of its own for every visit: the cards of the last visit, or an answer still on its way to it, would be out of
  // date after words were added.
  const [openedAt] = useState(() => Date.now());
  const dueKey = ['due-cards', user?.id, source.filter, day.start.toISOString(), openedAt];

  // Offline must be an error with a retry button here, not a wait without end.
  const scheduler = useQuery({
    queryKey: ['fsrs-scheduler'],
    queryFn: getScheduler,
    staleTime: Infinity,
    networkMode: 'always',
  });
  const due = useQuery({
    queryKey: dueKey,
    queryFn: () => apiClient.getDueCards(source.filter, day.end),
    staleTime: Infinity,
    gcTime: 0,
    networkMode: 'always',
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
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) await reloadCards();
    },
  });

  const card = due.data && pickCard(due.data.cards, now);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="w-4 h-4" /> Chọn bộ khác
        </Button>
        <p className="text-sm text-ink-soft">
          {source.name}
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
          {submitErrorMessage(submit.error, source)}
        </StatusText>
      )}

      {due.error || scheduler.error ? (
        <ErrorCard
          error={due.error}
          fallback="Không tải được thẻ ôn tập."
          onRetry={() => {
            void due.refetch();
            void scheduler.refetch();
          }}
        />
      ) : !due.data || !scheduler.data || (due.isFetching && due.data.cards.length === 0) ? (
        <p className="py-16 text-center text-sm text-ink-muted">Đang tải thẻ ôn tập...</p>
      ) : card ? (
        <CardErrorBoundary key={`${card.id}-${card.reps}`} onRetry={() => void reloadCards()}>
          <Flashcard
            card={card}
            wordForm={user?.wordForms?.[card.word.languageCode]}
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
  const [selected, setSelected] = useState<{ source: ReviewSource; notice: string | null } | null>(null);
  const day = localDay(new Date());

  const lists = useQuery({
    queryKey: ['word-lists', user?.id, day.start.toISOString()],
    queryFn: () => apiClient.getWordLists(day.end),
  });
  const shownLists = shownData(lists);

  const courses = useQuery({
    queryKey: ['review-courses', user?.id, day.start.toISOString()],
    queryFn: () => apiClient.getReviewCourses(day.end),
    refetchOnMount: 'always',
  });
  const shownCourses = shownData(courses);

  const open = (source: ReviewSource, notice: string | null = null) => setSelected({ source, notice });
  const listSource = (list: WordList): ReviewSource => ({ name: list.name, filter: { wordListId: list.id } });

  const start = useMutation({
    mutationFn: (list: WordList) => apiClient.startWordList(list.id, localDay(new Date()).start),
    onSuccess: (result, list) => open(listSource(list), startMessage(result)),
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-ink flex items-center gap-2">
        <Layers className="w-6 h-6 text-accent-text" />
        Ôn tập
      </h1>

      {selected ? (
        <ReviewSession
          source={selected.source}
          notice={selected.notice}
          onBack={() => {
            setSelected(null);
            void queryClient.invalidateQueries({ queryKey: ['word-lists'] });
            void queryClient.invalidateQueries({ queryKey: ['review-courses'] });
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
                  <Button onClick={() => open(listSource(list))}>Ôn ngay</Button>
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

          {/* An older API does not have this yet: word lists work without it. */}
          {!isEndpointUnavailableError(courses.error) && (
            <section aria-labelledby="course-words-heading" className="space-y-4 pt-4">
              <h2 id="course-words-heading" className="text-lg font-bold text-ink">
                Từ trong khóa học
              </h2>
              <QueryStatus query={courses} loading="Đang tải khóa học..." fallback="Không tải được từ trong khóa học." />
              {shownCourses?.length === 0 && (
                <EmptyCard>Chưa có từ nào. Mở một bài học có bảng từ vựng rồi bấm "Thêm vào Ôn tập".</EmptyCard>
              )}
              {shownCourses?.map((course) => (
                <Card key={course.courseId} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-medium text-accent-text">{course.languageName}</p>
                    <h3 className="font-bold text-ink break-words">{course.title}</h3>
                    <p className="text-sm text-ink-soft">
                      Đã học {course.startedCount} từ · <strong>{course.dueCount} thẻ đến hạn hôm nay</strong>
                    </p>
                  </div>
                  {course.dueCount > 0 && (
                    <Button
                      className="shrink-0"
                      onClick={() => open({ name: course.title, filter: { courseId: course.courseId } })}
                    >
                      Ôn ngay
                    </Button>
                  )}
                </Card>
              ))}
            </section>
          )}
        </>
      )}

      {/* The words of a course are its author's own, not from these sources. */}
      <p hidden={selected !== null && isCourse(selected.source)} className="text-xs text-center text-ink-muted">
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
