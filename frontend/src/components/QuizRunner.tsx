// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file (chuyển từ QuizPage), nhận nguồn quiz thay cho bài học; hạn nộp cắt ngang bài đang làm

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, getUserErrorMessage } from '@/api/client';
import { QuizAttempt } from '@/components/QuizAttempt';
import { QuizTopBar } from '@/components/QuizTopBar';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { newQuizDraft, quizDraftKey, readQuizDraft, removeOldQuizDrafts, removeQuizDraft } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { quizKey } from '@/lib/quizSource';
import type { QuizSource } from '@/lib/quizSource';
import type { LessonQuiz } from '@/types/api';

/** Loads the questions, asks before a clock starts, and runs one attempt after the other. */
export function QuizRunner({
  source,
  summary,
  userId,
  onLeave,
  onChanged,
}: {
  source: QuizSource;
  summary: Pick<LessonQuiz, 'questionCount' | 'timeLimitMinutes'>;
  /** Whose attempt it is: people may share a browser. */
  userId: string;
  onLeave: () => void;
  /** Called after each graded attempt, and when the quiz turns out to be gone. */
  onChanged: () => void;
}) {
  const { closing } = source;
  const queryClient = useQueryClient();
  const draftKey = quizDraftKey(userId, source.id);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The attempt under way. Null: not started, or a quiz without a limit, which needs no start. */
  const [attempt, setAttempt] = useState<{ draft: QuizDraft | null; isResumed: boolean } | null>(() => {
    removeOldQuizDrafts(draftKey);
    const draft = readQuizDraft(draftKey);
    return draft && { draft, isResumed: true };
  });
  const [round, setRound] = useState(0);
  const [ranOutBlank, setRanOutBlank] = useState(false);
  /** Homework whose due time is over: nothing new can be started, unless that time changes. */
  const isDueOver = () => closing !== null && closing.at <= Date.now();
  const [wasDueOver, setWasDueOver] = useState(() => attempt === null && isDueOver());
  const isClosed = wasDueOver && isDueOver();
  const summaryLimit = summary.timeLimitMinutes ?? null;

  // Loaded once per attempt: questions must not change while the learner is answering.
  const quiz = useQuery({
    queryKey: quizKey(source.id),
    queryFn: source.load,
    staleTime: Infinity,
    gcTime: 0,
    enabled: !isClosed && (attempt !== null || summaryLimit === null),
  });
  // The page may have been loaded before the author set a limit.
  const limit = summaryLimit ?? quiz.data?.timeLimitMinutes ?? null;

  const start = useMutation({ mutationFn: source.load });
  const handleStart = () =>
    // Callbacks of `mutate`: the clock must not start when the learner has left before the questions came.
    start.mutate(undefined, {
      onSuccess: (loaded) => {
        queryClient.setQueryData(quizKey(source.id), loaded);
        setRanOutBlank(false);
        // Another tab may have started since this page was opened.
        const running = readQuizDraft(draftKey);
        // From here on, not from the click: a sleeping API must not cost time.
        setAttempt({ draft: running ?? newQuizDraft(loaded.timeLimitMinutes ?? null), isResumed: running !== null });
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === 404) onChanged();
      },
    });

  const isGone = quiz.error instanceof ApiError && quiz.error.status === 404;
  useEffect(() => {
    if (!isGone) return;
    if (attempt) {
      if (!source.keepsDraftWhenGone) removeQuizDraft(draftKey);
      setAttempt(null);
    }
    // Trying again would never help, so let the page find out that there is no quiz.
    onChanged();
    // Once per answer of the server: when the page could not load the lesson again, the next click must tell it again.
  }, [isGone, quiz.errorUpdateCount]);

  // Back at the start: the button that led here is gone.
  useEffect(() => {
    if (round > 0) headingRef.current?.focus();
  }, [round]);

  const restart = (options?: { ranOutBlank: boolean }) => {
    setAttempt(null);
    setRound((n) => n + 1);
    setRanOutBlank(options?.ranOutBlank === true);
    setWasDueOver(isDueOver());
    start.reset();
    if (limit === null) void quiz.refetch();
  };

  const mustStart = !attempt && limit !== null;
  if (!isClosed && !mustStart && quiz.data) {
    return (
      <QuizAttempt
        key={round}
        source={source}
        draftKey={draftKey}
        quiz={quiz.data}
        initialDraft={attempt?.draft ?? null}
        isResumed={attempt?.isResumed ?? false}
        isReloading={quiz.isFetching}
        reloadError={quiz.error}
        onReload={() => void quiz.refetch()}
        onRestart={restart}
        onLeave={onLeave}
        onChanged={onChanged}
      />
    );
  }

  return (
    <>
      <QuizTopBar title={source.title} onExit={onLeave} />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-8 sm:py-12">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-ink">
          {source.heading}
        </h2>
        {ranOutBlank && (
          <StatusText tone="warning" role="alert">
            {isClosed ? 'Đã đến hạn nộp' : 'Đã hết giờ'}, bạn chưa trả lời câu nào nên bài không được nộp.
          </StatusText>
        )}
        {isClosed ? (
          <div className="space-y-3">
            {!ranOutBlank && <p className="text-ink">Đã đến hạn nộp, không bắt đầu lượt mới được nữa.</p>}
            <Button size="lg" onClick={onLeave}>
              {source.backLabel}
            </Button>
          </div>
        ) : mustStart ? (
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-6">
            <p className="font-medium text-ink">
              Bài có {summary.questionCount} câu, làm trong {limit} phút.
            </p>
            <p className="text-sm text-ink-soft">
              Đồng hồ chạy khi câu hỏi hiện ra. Rời trang thì đồng hồ vẫn chạy. Hết giờ, bài được tự nộp.
            </p>
            {source.startNote && <StatusText tone="warning">{source.startNote}</StatusText>}
            {start.error && (
              <StatusText tone="danger" role="alert">
                {getUserErrorMessage(start.error, 'Không tải được quiz.')}
              </StatusText>
            )}
            <Button size="lg" disabled={start.isPending} onClick={handleStart}>
              {start.isPending ? 'Đang tải câu hỏi...' : 'Bắt đầu làm bài'}
            </Button>
          </div>
        ) : quiz.isLoading ? (
          <p role="status" className="py-6 text-center text-sm text-ink-muted">
            Đang tải quiz...
          </p>
        ) : (
          <div className="py-6 text-center space-y-3">
            <StatusText tone="danger" role="alert" className="justify-center">
              {getUserErrorMessage(quiz.error, 'Không tải được quiz.')}
            </StatusText>
            <Button size="lg" variant="outline" disabled={quiz.isFetching} onClick={() => void quiz.refetch()}>
              Tải lại
            </Button>
          </div>
        )}
      </main>
    </>
  );
}
