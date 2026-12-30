// LỊCH SỬ THAY ĐỔI
// 2026-12-30: câu số không đọc được thì ở lại một lần trước khi sang câu sau
// 2026-12-30: giữ câu trả lời của mọi loại câu phải gõ
// 2026-12-30: được gia hạn thì xóa dòng lỗi hết hạn của lần nộp trước
// 2026-12-30: nhận nguồn quiz (bài học hoặc bài về nhà); gửi mã lượt làm; hạn nộp cắt ngang; bài không giới hạn giờ có nháp
// 2026-12-28: đánh dấu "đã nộp" trước mọi lần gửi, bỏ dấu khi gửi lỗi mà còn giờ; mỗi lúc một hộp thoại; bấm đúp "Thoát quiz" chỉ lùi một trang; thu lề chân trang để chữ không xuống dòng ở 360px
// 2026-12-28: tạo file từ QuizSection: làm từng câu, đánh dấu, bảng số câu thay cho bấm nộp hai lần, hỏi trước khi rời; phần nộp, hết giờ, 409 và hai tab giữ nguyên logic

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useBlocker, useLocation, useNavigate } from 'react-router-dom';
import type { BlockerFunction } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Flag, LayoutGrid, RotateCcw, TriangleAlert } from 'lucide-react';
import { ApiError, getUserErrorMessage } from '@/api/client';
import { AttemptReview } from '@/components/AttemptReview';
import { Cat } from '@/components/Cat';
import { QuestionGrid } from '@/components/QuestionGrid';
import { QuizClock } from '@/components/QuizClock';
import { QuizPassageText } from '@/components/QuizPassageText';
import { QuizQuestionField, isUnreadableNumber } from '@/components/QuizQuestionField';
import { QuizTopBar } from '@/components/QuizTopBar';
import { StatusText } from '@/components/StatusText';
import { Button, Modal } from '@/components/ui/primitives';
import { formatDue } from '@/lib/assignments';
import { earliest, useQuizDraft } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { groupByPassage, questionRange } from '@/lib/quizPassages';
import { quizKey, submitErrorText, submitQuizKey } from '@/lib/quizSource';
import type { QuizSource } from '@/lib/quizSource';
import { stopSpeaking, useVoice } from '@/lib/speech';
import { cn } from '@/lib/utils';
import type { Quiz, QuizAttemptResult, QuizErrorCode, QuizQuestion } from '@/types/api';

/** A reload may have removed the option that was chosen. */
const usableAnswer = (question: QuizQuestion, answers: Record<string, string>) => {
  const answer = answers[question.id] ?? '';
  return question.type !== 'SingleChoice' || question.options.includes(answer) ? answer : '';
};
const isBlank = (question: QuizQuestion, answers: Record<string, string>) => !usableAnswer(question, answers).trim();
const countBlank = (quiz: Quiz, answers: Record<string, string>) =>
  quiz.questions.filter((q) => isBlank(q, answers)).length;

/** The questions have changed. Other conflicts of homework cannot be helped by loading them again. */
const isQuizChanged = (error: Error | null) =>
  error instanceof ApiError && error.status === 409 && (error.code ?? 'QuizChanged') === ('QuizChanged' satisfies QuizErrorCode);

/** One attempt, from the questions to the result. Give it a new `key` for the next attempt. */
export function QuizAttempt({
  source,
  draftKey,
  quiz,
  initialDraft,
  isResumed,
  isReloading,
  reloadError,
  onReload,
  onRestart,
  onLeave,
  onChanged,
}: {
  source: QuizSource;
  draftKey: string;
  quiz: Quiz;
  /** Null for a new attempt without a time limit. */
  initialDraft: QuizDraft | null;
  /** The draft was found in the browser, not made just now. */
  isResumed: boolean;
  isReloading: boolean;
  /** Why the last reload failed; null once one succeeds. */
  reloadError: Error | null;
  onReload: () => void;
  /** `ranOutBlank`: the time was over without a single answer, so nothing was submitted. */
  onRestart: (options?: { ranOutBlank: boolean }) => void;
  onLeave: () => void;
  /** Graded, or the quiz turned out to be gone or closed. */
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  /** The answer that kept the learner at its question once, because it is no number. */
  const [heldBack, setHeldBack] = useState<{ id: string; answer: string } | null>(null);
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [isExitAsked, setIsExitAsked] = useState(false);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  /** Of the time limit. */
  const [deadline, setDeadline] = useState<number | null>(null);
  const [isExpired, setIsExpired] = useState(false);
  /** After the deadline: the questions must be loaded again before submitting can work. */
  const [mustReload, setMustReload] = useState(false);
  const isSending = useRef(false);
  /** The learner has confirmed leaving. */
  const mayLeave = useRef(false);
  /** Enter was pressed in a typed answer, so the next one can be typed right away. */
  const isTyping = useRef(false);
  const shownPassageId = useRef<string | null>(null);
  const fieldRef = useRef<HTMLFieldSetElement>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const voice = useVoice(quiz.language?.ttsLocale);

  const closesAt = source.closing?.at ?? null;
  const end = earliest(deadline, closesAt);
  const isEndedByDue = end !== null && end === closesAt;
  const endText = isEndedByDue ? 'Đã đến hạn nộp' : 'Đã hết giờ';

  const draft = useQuizDraft(draftKey, initialDraft, isResumed, closesAt, (claimed) => {
    setAnswers(claimed.answers);
    setFlagged(claimed.flagged);
    setCurrentId(claimed.current);
    setDeadline(claimed.deadline);
  });

  // The question shown may be gone after a reload. Settled right here, or it would move along as blanks are filled.
  const { questions } = quiz;
  let index = questions.findIndex((q) => q.id === currentId);
  if (index < 0) {
    index = Math.max(0, questions.findIndex((q) => isBlank(q, answers)));
    if (questions.length > 0) setCurrentId(questions[index].id);
  }
  const question = questions[index];
  const passageOf = (q: QuizQuestion) => quiz.passages?.find((p) => p.id === q.passageId) ?? null;
  const group = groupByPassage(questions, passageOf).find((g) => index < g.start + g.items.length);
  const passage = group?.passage ?? null;
  const blankCount = countBlank(quiz, answers);
  const flaggedCount = questions.filter((q) => flagged.includes(q.id)).length;

  const submit = useMutation({
    mutationKey: submitQuizKey(source.id),
    /** Null when the time is over and nothing was answered: such an attempt is not submitted. */
    mutationFn: async ({ reloadFirst, isLate }: { reloadFirst: boolean; isLate: boolean }) => {
      let current = quiz;
      if (isLate && Object.values(answers).every((answer) => !answer.trim())) return null;
      if (reloadFirst) {
        // Here and not with a refetch, which would wait for the network to come back.
        await queryClient.cancelQueries({ queryKey: quizKey(source.id) });
        current = await source.load();
        queryClient.setQueryData<Quiz>(quizKey(source.id), (shown) => shown && current);
        setMustReload(false);
      }
      if (isLate && countBlank(current, answers) === current.questions.length) return null;
      return source.submit(
        current.questions.map((q) => ({ questionId: q.id, answer: usableAnswer(q, answers) })),
        draft.getCode()
      );
    },
    // These also run after the learner has left the page.
    onSuccess: (saved) => {
      draft.finish();
      if (!saved) return;
      setResult(saved);
      onChanged();
    },
    onError: (error) => {
      // With time left the attempt goes on, so it must be submitted at the end. After that, this was the one try.
      draft.save({ sent: end !== null && end <= Date.now() });
      if (!(error instanceof ApiError)) return;
      if (isQuizChanged(error)) setMustReload(true);
      else if (error.status === 404 || error.status === 409) {
        if (!source.keepsDraftWhenGone) draft.finish();
        onChanged();
      }
    },
    onSettled: () => {
      isSending.current = false;
    },
  });
  const isOutdated = isQuizChanged(submit.error);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const hasEnded = draft.holder === 'ended' && !result;
  useEffect(() => {
    // For the best score.
    if (hasEnded) onChanged();
  }, [hasEnded]);

  const isAnswering = draft.holder === 'here' && !result;
  useEffect(() => {
    const field = fieldRef.current;
    if (!isAnswering || !field) return;
    const passageId = passage?.id ?? null;
    // On a low screen passage and question scroll together: a new passage comes first, then only its questions.
    if (shownPassageId.current === passageId) field.scrollIntoView({ block: 'start' });
    shownPassageId.current = passageId;
    const input = isTyping.current ? field.querySelector<HTMLInputElement>('input:not([type=radio])') : null;
    isTyping.current = false;
    (input ?? field).focus({ preventScroll: true });
  }, [question?.id, isAnswering]);

  // Phones open a keyboard over the page, or shrink the page for it: keep what is being typed in sight.
  useEffect(() => {
    const viewport = window.visualViewport;
    const showInput = () => {
      const active = document.activeElement;
      if (active?.matches('input:not([type=radio])') && fieldRef.current?.contains(active)) {
        active.scrollIntoView({ block: 'center' });
      }
    };
    viewport?.addEventListener('resize', showInput);
    return () => viewport?.removeEventListener('resize', showInput);
  }, []);

  // Leaving. Only Back and "Thoát" ask: what the app does by itself (login after a 401, the next lesson) must go through.
  const isTimed = deadline !== null;
  const isLostOnExit =
    isAnswering && !draft.isKept() && (isTimed || questions.some((q) => !isBlank(q, answers)));
  const mustAsk = isLostOnExit || (isAnswering && isTimed && !isExpired && !submit.isPending);
  const blocker = useBlocker(
    useCallback<BlockerFunction>(({ historyAction }) => mustAsk && !mayLeave.current && historyAction === 'POP', [mustAsk])
  );
  useEffect(() => {
    mayLeave.current = false;
  }, [location]);
  // Also while it goes back, which takes a moment.
  const isExitOpen = isExitAsked || blocker.state !== 'unblocked';
  const leaveQuiz = () => {
    // A second click must not go back twice.
    if (mayLeave.current) return;
    mayLeave.current = true;
    if (blocker.state === 'blocked') blocker.proceed();
    else onLeave();
  };
  const stay = () => {
    setIsExitAsked(false);
    if (blocker.state === 'blocked') blocker.reset();
  };
  useEffect(() => {
    if (!mustAsk) stay();
  }, [mustAsk]);
  useEffect(() => {
    if (!isLostOnExit) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isLostOnExit]);

  const send = (reloadFirst: boolean, isLate: boolean) => {
    // Noted before sending: the server may have the answers even if nothing comes back, and other tabs must keep off.
    if (isSending.current || !draft.save({ sent: true })) return;
    isSending.current = true;
    stopSpeaking();
    setIsGridOpen(false);
    setMustReload(reloadFirst);
    submit.mutate(
      { reloadFirst, isLate },
      // Only while the learner is still here.
      { onSuccess: (saved) => !saved && onRestart({ ranOutBlank: true }) }
    );
  };

  const expire = () => {
    setIsExpired(true);
    // Being submitted right now, or tried after the deadline before a reload: only a click sends it again.
    if (!draft.wasSent()) send(isOutdated || isReloading || Boolean(reloadError), true);
  };

  // Homework: the learner has got more time, or may be late now.
  useEffect(() => {
    const isOpen = closesAt === null || closesAt > Date.now();
    if (isOpen && submit.error instanceof ApiError && submit.error.code === ('AssignmentClosed' satisfies QuizErrorCode)) submit.reset();
    if (!isExpired || (end !== null && end <= Date.now())) return;
    setIsExpired(false);
    if (!submit.isPending) draft.save({ sent: false });
  }, [closesAt]);

  const canSubmit = !submit.isPending && !isExpired && !isReloading && !reloadError && !isOutdated;

  const reload = () => {
    submit.reset();
    onReload();
  };

  const goTo = (next: number) => {
    const { id } = questions[next];
    if (!draft.save({ current: id })) return;
    setCurrentId(id);
  };
  const answer = question ? usableAnswer(question, answers) : '';
  const isHeldBack = heldBack !== null && heldBack.id === question?.id && heldBack.answer === answer;
  /** True once for each answer that cannot be read: otherwise the next question would come before the reminder is seen. */
  const holdBack = () => {
    if (isHeldBack || submit.isPending || isExpired || !isUnreadableNumber(question, answer)) return false;
    setHeldBack({ id: question.id, answer });
    return true;
  };
  const goOn = () => (index < questions.length - 1 ? goTo(index + 1) : setIsGridOpen(true));

  /** Enter never submits the attempt. */
  const handleEnter = (e: FormEvent) => {
    e.preventDefault();
    if (holdBack()) return;
    isTyping.current = question.type !== 'SingleChoice';
    goOn();
  };

  const toggleFlag = () => {
    const next = flagged.includes(question.id) ? flagged.filter((id) => id !== question.id) : [...flagged, question.id];
    if (draft.save({ flagged: next, current: question.id })) setFlagged(next);
  };

  if (result) {
    const { next } = source;
    const own = Object.fromEntries(questions.map((q) => [q.id, usableAnswer(q, answers)]));
    const graded = Object.fromEntries(result.results.map((r) => [r.questionId, r.givenAnswer ?? own[r.questionId] ?? '']));
    // Without the questions there is no telling.
    const isMaybeEdited = result.results.length === 0 || questions.some(({ id }) => (graded[id] ?? '').trim() !== own[id].trim());
    return (
      <div className="min-h-[calc(100dvh-var(--notice-height))] pb-[env(safe-area-inset-bottom)]">
        <QuizTopBar title={source.title} />
        <main>
          <AttemptReview
            questions={questions}
            passages={quiz.passages ?? []}
            answers={result.isRepeat ? graded : own}
            results={result.results}
            language={quiz.language}
            answersOpenAt={result.answersOpenAt}
          >
            <p
              ref={resultRef}
              tabIndex={-1}
              role="status"
              className={cn(
                'flex items-center gap-3 rounded-xl border p-4 text-sm font-semibold',
                result.passed
                  ? 'border-success-line bg-success-soft text-success'
                  : 'border-warning-line bg-warning-soft text-warning'
              )}
            >
              {result.passed ? (
                <Cat pose="happy" className="h-20 w-20 shrink-0" />
              ) : (
                <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              {submit.variables?.isLate && `${endText}. `}
              {result.passed ? 'Bạn đã đạt quiz!' : `Chưa đạt, cần ${result.passPercent}%.`} Đúng {result.correctCount}/
              {result.totalCount} câu ({result.scorePercent}%).
            </p>
            {result.isRepeat && result.submittedAt && (
              <StatusText tone="warning">
                Bài này đã được nộp lúc {formatDue(result.submittedAt)}
                {isMaybeEdited && ', phần sửa sau đó không được tính'}.
              </StatusText>
            )}
            <div className="flex flex-wrap gap-2">
              {result.passed && next && (
                <Button size="lg" onClick={() => navigate(next.to, { replace: true })}>
                  {next.label} <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              )}
              {source.canRestart && (
                <Button size="lg" variant={result.passed || !next ? 'outline' : 'primary'} onClick={() => onRestart()}>
                  <RotateCcw aria-hidden="true" className="h-4 w-4" /> Làm lại
                </Button>
              )}
              <Button size="lg" variant={next ? 'outline' : 'primary'} onClick={onLeave}>
                {source.backLabel}
              </Button>
            </div>
          </AttemptReview>
        </main>
      </div>
    );
  }

  if (draft.holder === null || !question) return null;

  if (draft.holder !== 'here') {
    return (
      <>
        <QuizTopBar title={source.title} onExit={onLeave} />
        <main className="mx-auto max-w-xl space-y-3 px-4 py-10">
          <StatusText tone="warning" role="status">
            {hasEnded
              ? initialDraft?.deadline
                ? 'Bài này đã được nộp hoặc đã hết giờ ở tab khác.'
                : 'Bài này đã được nộp hoặc bắt đầu lại ở tab khác.'
              : 'Bài này đang được làm ở tab khác.'}
          </StatusText>
          {(!hasEnded || source.canRestart) && (
            <Button size="lg" variant="outline" onClick={() => (hasEnded ? onRestart() : draft.claim())}>
              {hasEnded ? 'Làm lại' : 'Làm tiếp ở đây'}
            </Button>
          )}
        </main>
      </>
    );
  }

  const isFlagged = flagged.includes(question.id);
  const isLast = index === questions.length - 1;

  return (
    <div className="flex h-[calc(100dvh-var(--notice-height))] flex-col">
      <QuizTopBar title={source.title} onExit={() => (mustAsk ? setIsExitAsked(true) : onLeave())}>
        {end !== null && !isExpired && (
          <QuizClock
            deadline={end}
            isResumed={isResumed}
            farText={isEndedByDue ? source.closing?.text : undefined}
            onExpire={expire}
          />
        )}
      </QuizTopBar>

      {/* About the whole attempt, so it stays in sight at every question. */}
      <div className="max-h-[40%] shrink-0 space-y-2 overflow-y-auto border-b border-line bg-raised px-4 py-3 empty:hidden sm:px-6">
        {isExpired ? (
          <StatusText tone="warning" role="status">
            {endText}.{' '}
            {submit.isPending
              ? 'Đang nộp bài...'
              : isOutdated
                ? 'Đề vừa được sửa. Câu mới sẽ tính là bỏ trống.'
                : submit.error
                  ? 'Bài chưa được nộp, câu trả lời của bạn vẫn được giữ.'
                  : 'Lần nộp trước chưa có kết quả, hãy bấm nút dưới đây để nộp lại.'}
          </StatusText>
        ) : (
          submit.isPending && (
            <p role="status" className="text-sm font-medium text-ink">
              Đang nộp bài...
            </p>
          )
        )}
        {submit.error && !(isExpired && isOutdated) && (
          <StatusText tone="danger" role="alert">
            {submitErrorText(submit.error, 'Không nộp được bài. Vui lòng thử lại.')}
          </StatusText>
        )}
        {reloadError && !isReloading && !isExpired && (
          <StatusText tone="danger" role="alert">
            Không tải lại được câu hỏi: {getUserErrorMessage(reloadError, 'vui lòng thử lại.')}
          </StatusText>
        )}
        {isExpired ? (
          <Button size="lg" disabled={submit.isPending} onClick={() => send(mustReload, true)}>
            {submit.isPending ? 'Đang nộp bài...' : mustReload ? 'Tải lại đề và nộp' : 'Nộp lại'}
          </Button>
        ) : (
          (isOutdated || isReloading || reloadError) && (
            <Button size="lg" variant="outline" disabled={isReloading} onClick={reload}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />{' '}
              {isReloading ? 'Đang tải lại câu hỏi...' : reloadError ? 'Thử lại' : 'Tải lại câu hỏi'}
            </Button>
          )
        )}
      </div>

      {/* Side by side or one above the other, each scrolling on its own. On a low screen (`short`) they scroll as one. */}
      <main
        key={passage?.id ?? 'no passage'}
        className="flex min-h-0 flex-1 flex-col lg:flex-row short:block short:overflow-y-auto"
      >
        {passage && group && (
          <div
            role="region"
            aria-label={`Đoạn văn cho ${questionRange(group.start, group.items.length)}`}
            // Scrolls on its own, so the keyboard must be able to reach it.
            tabIndex={0}
            className="h-[38%] shrink-0 space-y-3 overflow-y-auto border-b-2 border-line-strong bg-surface px-4 py-4 focus-visible:-outline-offset-2 sm:px-6 lg:h-auto lg:w-1/2 lg:border-b-0 lg:border-r lg:border-line lg:px-8 lg:py-6 short:h-auto short:overflow-visible"
          >
            <p className="text-sm font-semibold text-ink-soft">
              Đọc đoạn văn và trả lời {questionRange(group.start, group.items.length)}
            </p>
            <QuizPassageText passage={passage} language={quiz.language} />
          </div>
        )}
        <div
          key={question.id}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8 lg:py-6 short:overflow-visible"
        >
          <form onSubmit={handleEnter} className="relative mx-auto max-w-2xl">
            <QuizQuestionField
              question={question}
              number={index + 1}
              language={quiz.language}
              voice={voice}
              value={answer}
              disabled={submit.isPending || isExpired}
              isHeldBack={isHeldBack}
              fieldRef={fieldRef}
              onChange={(value) => {
                const next = { ...answers, [question.id]: value };
                if (draft.save({ answers: next, current: question.id })) setAnswers(next);
              }}
            />
            <Button
              type="button"
              variant="ghost"
              aria-pressed={isFlagged}
              className={cn('absolute -top-1.5 right-0 h-11 px-3', isFlagged && 'bg-accent-soft text-accent-text')}
              onClick={toggleFlag}
            >
              <Flag aria-hidden="true" className={cn('h-4 w-4', isFlagged && 'fill-current')} /> Đánh dấu xem lại
            </Button>
          </form>
        </div>
      </main>

      <footer className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <nav aria-label="Chuyển câu" className="mx-auto flex max-w-7xl items-center justify-between gap-1 px-3 py-2 sm:gap-2 sm:px-6">
          <Button variant="outline" className="h-11 px-2 sm:px-5" disabled={index === 0} onClick={() => goTo(index - 1)}>
            <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Trước
          </Button>
          <Button variant="ghost" className="h-11 px-2 sm:px-3" aria-haspopup="dialog" onClick={() => setIsGridOpen(true)}>
            <LayoutGrid aria-hidden="true" className="h-4 w-4" /> Đã làm {questions.length - blankCount}/{questions.length}
          </Button>
          <Button className="h-11 px-2 sm:px-5" aria-haspopup={isLast ? 'dialog' : undefined} onClick={() => (isLast || !holdBack()) && goOn()}>
            {isLast ? 'Nộp bài' : 'Sau'} <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        </nav>
      </footer>

      <Modal open={isGridOpen && !isExitOpen} onClose={() => setIsGridOpen(false)} title="Bảng câu hỏi" maxWidth="max-w-2xl" isSheet>
        <div className="space-y-5 p-2">
          <QuestionGrid
            cells={questions.map((q) => ({
              id: q.id,
              state: isBlank(q, answers) ? 'blank' : 'done',
              isFlagged: flagged.includes(q.id),
              isCurrent: q.id === question.id,
            }))}
            onPick={(picked) => {
              setIsGridOpen(false);
              goTo(picked);
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-56 text-sm text-ink-soft">
              {blankCount > 0 ? (
                <StatusText tone="warning">Còn {blankCount} câu chưa trả lời, sẽ tính là sai.</StatusText>
              ) : (
                <p>Bạn đã trả lời hết các câu.</p>
              )}
              {flaggedCount > 0 && <p className="mt-1">{flaggedCount} câu đang đánh dấu.</p>}
              {!canSubmit && !submit.isPending && !isExpired && <p className="mt-1">Hãy tải lại câu hỏi rồi mới nộp được.</p>}
            </div>
            <Button size="lg" disabled={!canSubmit} onClick={() => canSubmit && send(false, false)}>
              {submit.isPending ? 'Đang nộp bài...' : blankCount > 0 ? 'Vẫn nộp bài' : 'Nộp bài'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={isExitOpen}
        onClose={stay}
        title="Thoát khỏi quiz?"
        maxWidth="max-w-md"
        isSheet
      >
        <div className="space-y-5 p-2">
          <p className="text-sm text-ink-soft">
            {!isLostOnExit
              ? 'Đồng hồ vẫn chạy, bài làm được giữ trên máy này.'
              : submit.isPending
                ? 'Bài đang được nộp. Nếu bạn rời đi mà nộp bị lỗi thì câu trả lời sẽ mất.'
                : 'Trình duyệt này không lưu được bài làm. Rời đi thì câu trả lời sẽ mất.'}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="lg" variant="outline" onClick={stay}>
              Ở lại
            </Button>
            <Button size="lg" onClick={leaveQuiz}>
              Thoát quiz
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
