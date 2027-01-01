// LỊCH SỬ THAY ĐỔI
// 2027-01-01: màn hình thấp không cuộn qua bài đọc mới; bấm đúp "Kiểm tra" chỉ gửi một lần; đổi câu báo khi câu vừa được sửa
// 2026-12-31: tạo file, phiên làm lại câu sai

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { ApiError, ConnectionError, apiClient, getUserErrorMessage } from '@/api/client';
import { QuestionBody } from '@/components/AttemptQuestions';
import { EmptyCard } from '@/components/EmptyCard';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizPanes } from '@/components/QuizPanes';
import { QuizQuestionField, isUnreadableNumber } from '@/components/QuizQuestionField';
import { QuizTopBar } from '@/components/QuizTopBar';
import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { deviceTime } from '@/lib/assignments';
import { useLeaveQuiz } from '@/lib/lessonQuiz';
import { refreshMistakes, timeText } from '@/lib/mistakes';
import { newAttemptCode } from '@/lib/quizDraft';
import { groupByPassage } from '@/lib/quizPassages';
import { useShowQuestion } from '@/lib/showQuestion';
import { stopSpeaking, useVoice } from '@/lib/speech';
import type { CheckMistakeResult, MistakeItem, Mistakes, QuizQuestion } from '@/types/api';

const TITLE = 'Làm lại câu sai';

/** The answers, the word and the old answer stay out of the page until the question has been checked. */
const toAsk = ({ questionId, type, prompt, audioText, options }: MistakeItem): QuizQuestion => ({
  id: questionId, type, prompt, audioText, options,
});

/** `code` goes with the answer however often it is sent, so that it counts once. */
const newStep = (index: number) => ({ index, code: newAttemptCode(), answer: '' });

function nextStepText(result: CheckMistakeResult & { loadedAt: number }): string {
  if (result.hasLeft) return 'Câu này đã rời sổ.';
  if (!result.isCorrect || result.retryAt === null) return 'Câu này ở lại sổ để bạn làm lại.';
  return `Làm đúng lần nữa sau ${timeText(deviceTime(result.retryAt, result, result.loadedAt))} thì câu rời sổ.`;
}

function Session({ book, onLeave, onRestart }: { book: Mistakes; onLeave: () => void; onRestart: () => void }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(() => newStep(0));
  /** The answer that was held back once, because it is no number. */
  const [heldBack, setHeldBack] = useState<string | null>(null);
  const [tally, setTally] = useState({ right: 0, checked: 0, left: 0, gone: 0 });
  const fieldRef = useRef<HTMLFieldSetElement>(null);
  const outcomeRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLHeadingElement>(null);
  /** `isPending` only changes with the next render, which is too late for a double click. */
  const isSending = useRef(false);
  const showQuestion = useShowQuestion();

  const { items } = book;
  const item = items.at(step.index);
  const language = book.courses.find(({ id }) => id === item?.courseId)?.language ?? null;
  const voice = useVoice(language?.ttsLocale);

  const check = useMutation({
    mutationFn: async (asked: MistakeItem) => {
      const result = await apiClient.checkMistake(asked.questionId, { id: step.code, answer: step.answer, revision: asked.revision });
      return { ...result, loadedAt: Date.now() };
    },
    onSuccess: ({ isCorrect, hasLeft }) => {
      setTally((old) => ({
        ...old, checked: old.checked + 1, right: old.right + Number(isCorrect), left: old.left + Number(isCorrect && hasLeft),
      }));
      refreshMistakes(queryClient);
    },
    onError: (error) => {
      if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 409)) return;
      if (error.status === 404) setTally((old) => ({ ...old, gone: old.gone + 1 }));
      refreshMistakes(queryClient);
    },
    onSettled: () => {
      isSending.current = false;
    },
  });
  const { data: result, error } = check;
  const status = error instanceof ApiError ? error.status : null;
  /** It may have been graded: another answer now would look as if it counted. */
  const isUnknown = error instanceof ConnectionError || (status !== null && status >= 500);
  const refusal =
    status === 409
      ? 'Câu này vừa được người dạy sửa. Bạn làm lại ở phiên sau nhé.'
      : status === 404
        ? 'Câu này không còn trong sổ.'
        : null;
  const isOver = Boolean(result || refusal);

  useEffect(() => {
    const shown = isOver ? outcomeRef.current : fieldRef.current;
    if (!item) endRef.current?.focus();
    else if (shown) showQuestion(shown, item.passageId);
  }, [step.index, isOver]);

  if (!item) {
    const remaining = book.dueCount - tally.right - tally.gone;
    return (
      <>
        <QuizTopBar title={TITLE} />
        <main className="mx-auto w-full max-w-xl space-y-5 px-4 py-8">
          <EmptyCard pose={tally.right > 0 ? 'happy' : 'normal'}>
            <h2 ref={endRef} tabIndex={-1} className="text-xl font-bold text-ink focus-visible:outline-none">
              Xong phiên này
            </h2>
            <p className="mt-2 text-base text-ink-soft">
              {tally.checked > 0 ? `Đúng ${tally.right}/${tally.checked} câu đã kiểm tra.` : 'Bạn chưa kiểm tra câu nào.'}
            </p>
            {tally.left > 0 && <p className="text-base text-ink-soft">{tally.left} câu đã rời sổ.</p>}
            {remaining > 0 && <p className="text-base text-ink-soft">Còn {remaining} câu cần làm lại.</p>}
          </EmptyCard>
          <div className="flex flex-wrap justify-center gap-2">
            {remaining > 0 && (
              <Button size="lg" onClick={onRestart}>
                Làm tiếp
              </Button>
            )}
            <Button size="lg" variant={remaining > 0 ? 'outline' : 'primary'} onClick={onLeave}>
              Về Sổ câu sai
            </Button>
          </div>
        </main>
      </>
    );
  }

  const question = toAsk(item);
  const passageOf = ({ passageId }: MistakeItem) => book.passages.find(({ id }) => id === passageId) ?? null;
  const group = groupByPassage(items, passageOf).find((g) => step.index < g.start + g.items.length)!;
  const isBlank = !step.answer.trim();
  const isLast = step.index === items.length - 1;

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (isSending.current || isOver || isBlank) return;
    if (isUnreadableNumber(question, step.answer) && heldBack !== step.answer) return setHeldBack(step.answer);
    isSending.current = true;
    stopSpeaking();
    check.mutate(item);
  };
  const goOn = () => {
    if (isSending.current) return;
    check.reset();
    setHeldBack(null);
    setStep(newStep(step.index + 1));
  };

  return (
    <div className="flex h-[calc(100dvh-var(--notice-height))] flex-col">
      <QuizTopBar title={TITLE} onExit={onLeave}>
        <span className="shrink-0 text-sm tabular-nums text-ink-soft">
          Câu {step.index + 1}/{items.length}
        </span>
      </QuizTopBar>

      <QuizPanes group={group} language={language} questionId={item.questionId}>
        <form id="mistake-answer" onSubmit={send} className="mx-auto max-w-2xl space-y-5">
          {(result || refusal) && (
            <div
              ref={outcomeRef}
              tabIndex={-1}
              role="status"
              className="rounded-xl border border-line bg-raised p-4 focus-visible:outline-none"
            >
              {result ? (
                <StatusText tone={result.isCorrect ? 'success' : 'danger'} className="text-base">
                  <strong>{result.isCorrect ? 'Đúng.' : 'Sai.'}</strong> <span className="text-ink-soft">{nextStepText(result)}</span>
                </StatusText>
              ) : (
                <StatusText tone="warning">{refusal}</StatusText>
              )}
            </div>
          )}
          {result ? (
            <QuestionBody
              isOwn
              language={language}
              voice={voice}
              question={{
                ...question,
                wordText: item.wordText,
                state: result.isCorrect ? 'correct' : 'wrong',
                givenAnswer: result.givenAnswer,
                correctAnswers: result.correctAnswers,
                explanation: result.explanation,
              }}
            />
          ) : (
            <QuizQuestionField
              question={question}
              number={step.index + 1}
              language={language}
              voice={voice}
              value={step.answer}
              disabled={check.isPending || isUnknown || isOver}
              isHeldBack={heldBack === step.answer}
              fieldRef={fieldRef}
              onChange={(answer) => setStep({ ...step, answer })}
            />
          )}
          {error && !refusal && (
            <StatusText tone="danger" role="alert">
              {isUnknown
                ? 'Không nhận được kết quả từ máy chủ. Hãy gửi lại, câu trả lời không bị tính hai lần. Bạn cũng có thể bỏ qua câu này.'
                : getUserErrorMessage(error, 'Không kiểm tra được câu này. Vui lòng thử lại.')}
            </StatusText>
          )}
        </form>
      </QuizPanes>

      <footer className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-3 py-2 sm:px-6">
          {isOver ? (
            <Button className="h-11 px-5" onClick={goOn}>
              {isLast ? 'Xem kết quả' : 'Câu tiếp'} <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          ) : (
            <>
              <Button variant="ghost" className="h-11 px-5" disabled={check.isPending} onClick={goOn}>
                Bỏ qua
              </Button>
              {/* A browser needs the button to send a choice with Enter. */}
              <Button type="submit" form="mistake-answer" className="h-11 px-5" disabled={check.isPending || isBlank}>
                {check.isPending ? 'Đang kiểm tra...' : isUnknown ? 'Gửi lại' : 'Kiểm tra'}
              </Button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}

export function MistakePracticePage() {
  const [params] = useSearchParams();
  const courseId = params.get('course');
  const leave = useLeaveQuiz(`/mistakes${courseId ? `?course=${courseId}` : ''}`);
  // A key of its own for every session, and never loaded again: the questions must not change under the learner.
  const [session, setSession] = useState(newAttemptCode);
  const query = useQuery({
    queryKey: ['mistakes-practice', courseId, session],
    queryFn: () => apiClient.getMistakePractice(courseId),
    staleTime: Infinity,
    gcTime: 0,
  });
  const book = shownData(query);

  if (book && book.items.length > 0) {
    return <Session key={session} book={book} onLeave={leave} onRestart={() => setSession(newAttemptCode())} />;
  }
  return (
    <>
      <QuizTopBar title={TITLE} onExit={leave} />
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <QueryStatus
          query={query}
          loading="Đang tải câu hỏi..."
          fallback="Không tải được câu hỏi."
          notFound="Máy chủ đang cập nhật, chưa làm lại câu sai được. Vui lòng thử lại sau ít phút."
        />
        {book && <EmptyCard pose="happy">Không có câu nào cần làm lại lúc này.</EmptyCard>}
      </main>
    </>
  );
}
