// LỊCH SỬ THAY ĐỔI
// 2026-12-28: mở lại trang thì quên các lần nộp lỗi trước
// 2026-12-28: tạo file, trang làm quiz riêng (tách từ QuizSection)

import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, getUserErrorMessage, isAccessLost } from '@/api/client';
import { LessonLoadError } from '@/components/LessonLoadError';
import { QuizAttempt, quizKey } from '@/components/QuizAttempt';
import { QuizTopBar } from '@/components/QuizTopBar';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { submitQuizKey, useLeaveQuiz, useLessonRefresh } from '@/lib/lessonQuiz';
import { quizDraftKey, readQuizDraft, removeQuizDraft } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import type { LessonDetail, LessonQuiz } from '@/types/api';

/** Has no header or menu of the site: only the quiz. */
export function QuizPage() {
  const { id = '' } = useParams();
  return <LessonQuizPage key={id} lessonId={id} />;
}

function LessonQuizPage({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const leave = useLeaveQuiz(lessonId);
  const refreshLesson = useLessonRefresh(lessonId);
  // Left while the attempt was being sent, then came back: starting over or resuming could send it twice.
  const [isBeingSent] = useState(() => queryClient.isMutating({ mutationKey: submitQuizKey(lessonId) }) > 0);

  // Old news once the learner is back: the lesson must not show it after this visit.
  useEffect(() => {
    const cache = queryClient.getMutationCache();
    cache.findAll({ mutationKey: submitQuizKey(lessonId), status: 'error' }).forEach((failed) => cache.remove(failed));
  }, []);

  const { data: lesson, isPending, error, refetch } = useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: () => apiClient.getLesson(lessonId),
    enabled: !isBeingSent,
  });

  // The lesson says "Đang nộp bài..." and then shows the score.
  if (isBeingSent) return <Navigate to={`/lessons/${lessonId}`} replace />;

  if (isPending) {
    return (
      <>
        <QuizTopBar title="Quiz cuối bài" onExit={leave} />
        <p role="status" className="py-16 text-center text-sm text-ink-muted">
          Đang tải quiz...
        </p>
      </>
    );
  }

  // As in the lesson: a failed background reload keeps the attempt, unless the lesson is no longer accessible.
  if (!lesson || isAccessLost(error)) return <LessonLoadError error={error} onRetry={() => void refetch()} />;

  if (!lesson.quiz) {
    return (
      <>
        <QuizTopBar title={lesson.title} />
        <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
          <p role="alert" className="text-ink">
            Bài này không có quiz, hoặc quiz đã bị xóa.
          </p>
          <Button size="lg" onClick={leave}>
            Về bài học
          </Button>
        </main>
      </>
    );
  }

  return (
    <QuizRunner
      lesson={lesson}
      summary={lesson.quiz}
      userId={user?.id ?? ''}
      onLeave={leave}
      onLessonChanged={refreshLesson}
    />
  );
}

/** Loads the questions, asks before a clock starts, and runs one attempt after the other. */
export function QuizRunner({
  lesson,
  summary,
  userId,
  onLeave,
  onLessonChanged,
}: {
  lesson: Pick<LessonDetail, 'id' | 'title' | 'courseSlug' | 'nextLessonId'>;
  summary: LessonQuiz;
  /** Whose attempt it is: people may share a browser. */
  userId: string;
  onLeave: () => void;
  /** Called after each graded attempt, and when the quiz turns out to be gone. */
  onLessonChanged: () => void;
}) {
  const lessonId = lesson.id;
  const queryClient = useQueryClient();
  const draftKey = quizDraftKey(userId, lessonId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The attempt under way. Null: not started, or a quiz without a limit, which needs no start. */
  const [attempt, setAttempt] = useState<{ draft: QuizDraft | null; isResumed: boolean } | null>(() => {
    const draft = readQuizDraft(draftKey);
    return draft && { draft, isResumed: true };
  });
  const [round, setRound] = useState(0);
  const [ranOutBlank, setRanOutBlank] = useState(false);
  const summaryLimit = summary.timeLimitMinutes ?? null;

  // Loaded once per attempt: questions must not change while the learner is answering.
  const quiz = useQuery({
    queryKey: quizKey(lessonId),
    queryFn: () => apiClient.getLessonQuiz(lessonId),
    staleTime: Infinity,
    gcTime: 0,
    enabled: attempt !== null || summaryLimit === null,
  });
  // The lesson may have been loaded before the author set a limit.
  const limit = summaryLimit ?? quiz.data?.timeLimitMinutes ?? null;

  const start = useMutation({ mutationFn: () => apiClient.getLessonQuiz(lessonId) });
  const handleStart = () =>
    // Callbacks of `mutate`: the clock must not start when the learner has left before the questions came.
    start.mutate(undefined, {
      onSuccess: (loaded) => {
        queryClient.setQueryData(quizKey(lessonId), loaded);
        setRanOutBlank(false);
        // Another tab may have started since this page was opened.
        const running = readQuizDraft(draftKey);
        const minutes = loaded.timeLimitMinutes;
        // From here on, not from the click: a sleeping API must not cost time.
        const fresh = minutes
          ? { deadline: Date.now() + minutes * 60_000, minutes, answers: {}, current: null, flagged: [], owner: '', sent: false }
          : null;
        setAttempt({ draft: running ?? fresh, isResumed: running !== null });
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === 404) onLessonChanged();
      },
    });

  const isGone = quiz.error instanceof ApiError && quiz.error.status === 404;
  useEffect(() => {
    if (!isGone) return;
    if (attempt) {
      removeQuizDraft(draftKey);
      setAttempt(null);
    }
    // Trying again would never help, so let the page find out that there is no quiz.
    onLessonChanged();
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
    start.reset();
    if (limit === null) void quiz.refetch();
  };

  const mustStart = !attempt && limit !== null;
  if (!mustStart && quiz.data) {
    return (
      <QuizAttempt
        key={round}
        lesson={lesson}
        draftKey={draftKey}
        quiz={quiz.data}
        initialDraft={attempt?.draft ?? null}
        isResumed={attempt?.isResumed ?? false}
        isReloading={quiz.isFetching}
        reloadError={quiz.error}
        onReload={() => void quiz.refetch()}
        onRestart={restart}
        onLeave={onLeave}
        onLessonChanged={onLessonChanged}
      />
    );
  }

  return (
    <>
      <QuizTopBar title={lesson.title} onExit={onLeave} />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-8 sm:py-12">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-ink">
          Quiz cuối bài
        </h2>
        {ranOutBlank && (
          <StatusText tone="warning" role="alert">
            Đã hết giờ, bạn chưa trả lời câu nào nên bài không được nộp.
          </StatusText>
        )}
        {mustStart ? (
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-6">
            <p className="font-medium text-ink">
              Bài có {summary.questionCount} câu, làm trong {limit} phút.
            </p>
            <p className="text-sm text-ink-soft">
              Đồng hồ chạy khi câu hỏi hiện ra. Rời trang thì đồng hồ vẫn chạy. Hết giờ, bài được tự nộp.
            </p>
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
