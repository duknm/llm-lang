// LỊCH SỬ THAY ĐỔI
// 2026-12-28: báo quiz đã bị xóa kể cả khi câu hỏi chưa từng tải xong; "Đã hết giờ" chỉ ghi cho lần nộp sau hạn; nút không bị đồng hồ che
// 2026-12-28: thi tính giờ (khung bắt đầu, đồng hồ, nháp, tự nộp), bài đọc dùng chung, chữ gạch chân và in đậm
// 2026-12-24: ô gõ đáp án không mờ khi đã có kết quả
// 2026-12-24: có kết quả rồi thì không còn cảnh báo câu bỏ trống
// 2026-12-24: màu theo vai trò, mọi câu báo có icon, mèo vui khi đạt quiz, viền focus chung
// 2026-12-23: không cho nộp khi đang tải lại đề, báo lỗi khi tải lại thất bại; thông báo trượt dùng ngưỡng đã chấm
// 2026-12-23: tạo file

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ListChecks, RotateCcw, TriangleAlert, Volume2, XCircle } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { Cat } from '@/components/Cat';
import { MarkedText } from '@/components/MarkedText';
import { QuizClock } from '@/components/QuizClock';
import { StatusText } from '@/components/StatusText';
import { Button, Input } from '@/components/ui/primitives';
import { quizDraftKey, readQuizDraft, removeQuizDraft, useQuizDraft } from '@/lib/quizDraft';
import type { QuizDraft } from '@/lib/quizDraft';
import { groupByPassage, questionRange } from '@/lib/quizPassages';
import { speak, useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type {
  Language,
  LessonQuiz,
  Quiz,
  QuizAnswerResult,
  QuizAttemptResult,
  QuizPassage,
  QuizQuestion,
} from '@/types/api';

const MAX_ANSWER_LENGTH = 300;

const quizKey = (lessonId: string) => ['lesson-quiz', lessonId];

/** A reload may have removed the option that was chosen. */
const usableAnswer = (question: QuizQuestion, answers: Record<string, string>) => {
  const answer = answers[question.id] ?? '';
  return question.type === 'TypedAnswer' || question.options.includes(answer) ? answer : '';
};
const countBlank = (quiz: Quiz, answers: Record<string, string>) =>
  quiz.questions.filter((q) => !usableAnswer(q, answers).trim()).length;

// Stable reference: an inline callback would run again on every render and steal the focus.
const focusElement = (element: HTMLElement | null) => element?.focus();

function AudioPrompt({
  text,
  language,
  voice,
}: {
  text: string;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
}) {
  const [failed, setFailed] = useState(false);
  const [textShown, setTextShown] = useState(false);

  if (voice !== null && !failed) {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={!voice}
        className="scroll-mt-16"
        onClick={() => voice && speak(text, voice, () => setFailed(true))}
      >
        <Volume2 className="w-4 h-4" /> {voice ? 'Nghe' : 'Đang tìm giọng đọc...'}
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <StatusText tone="warning">
        {failed
          ? 'Không phát được âm thanh trên thiết bị này.'
          : `Thiết bị này không có giọng đọc${language ? ` ${language.name} (${language.ttsLocale})` : ' phù hợp'}.`}{' '}
        Bạn có thể xem chữ để làm câu này.
      </StatusText>
      {textShown ? (
        <p
          {...languageTextProps(language)}
          ref={focusElement}
          tabIndex={-1}
          className="scroll-mt-16 text-lg text-ink break-words"
        >
          {text}
        </p>
      ) : (
        <Button type="button" variant="outline" size="sm" className="scroll-mt-16" onClick={() => setTextShown(true)}>
          Hiện chữ
        </Button>
      )}
    </div>
  );
}

function AnswerResult({
  result,
  hasOptions,
  language,
}: {
  result: QuizAnswerResult;
  /** The right answer is one of the options, which may hold marks. */
  hasOptions: boolean;
  language: Language | null;
}) {
  const correctAnswer = result.correctAnswers.join(' / ');
  const Icon = result.isCorrect ? CheckCircle2 : XCircle;
  return (
    <div className="space-y-1 text-sm">
      <p
        className={cn(
          'flex items-center gap-1.5 font-semibold',
          result.isCorrect ? 'text-success' : 'text-danger'
        )}
      >
        <Icon className="w-4 h-4 shrink-0" /> {result.isCorrect ? 'Đúng' : 'Sai'}
      </p>
      {!result.isCorrect && (
        <p className="text-ink-soft break-words">
          Đáp án đúng:{' '}
          <strong {...languageTextProps(language)}>
            {hasOptions ? <MarkedText text={correctAnswer} /> : correctAnswer}
          </strong>
        </p>
      )}
      {result.explanation && (
        <p className="text-ink-soft whitespace-pre-line break-words">
          <MarkedText text={result.explanation} />
        </p>
      )}
    </div>
  );
}

function QuestionField({
  question,
  number,
  language,
  voice,
  value,
  result,
  disabled,
  onChange,
}: {
  question: QuizQuestion;
  number: number;
  language: Language | null;
  voice: SpeechSynthesisVoice | null | undefined;
  value: string;
  result: QuizAnswerResult | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="min-w-0 rounded-xl border border-line p-4 space-y-3">
      <legend className="px-1 text-xs font-semibold text-ink-muted">Câu {number}</legend>
      <p {...languageTextProps(language)} className="font-medium text-ink whitespace-pre-line break-words">
        <MarkedText text={question.prompt} />
      </p>
      {question.audioText && <AudioPrompt text={question.audioText} language={language} voice={voice} />}

      {question.type === 'SingleChoice' ? (
        <div className="space-y-2">
          {question.options.map((option) => (
            <label
              key={option}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-ink',
                value === option
                  ? 'border-accent-text bg-accent-soft'
                  : 'border-line',
                disabled ? 'cursor-default' : 'cursor-pointer'
              )}
            >
              <input
                type="radio"
                name={question.id}
                value={option}
                checked={value === option}
                disabled={disabled}
                onChange={() => onChange(option)}
                className="shrink-0 scroll-mt-16"
              />
              <span {...languageTextProps(language)} className="min-w-0 break-words">
                <MarkedText text={option} />
              </span>
            </label>
          ))}
        </div>
      ) : (
        <Input
          {...languageTextProps(language)}
          aria-label={`Câu trả lời cho câu ${number}`}
          className={cn('h-11 scroll-mt-16 text-base', result && 'disabled:opacity-100')}
          maxLength={MAX_ANSWER_LENGTH}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {result && <AnswerResult result={result} hasOptions={question.type === 'SingleChoice'} language={language} />}
    </fieldset>
  );
}

function PassageText({
  passage,
  range,
  language,
}: {
  passage: QuizPassage;
  /** "câu 23 đến 28". */
  range: string;
  language: Language | null;
}) {
  return (
    <div
      role="region"
      aria-label={`Đoạn văn cho ${range}`}
      // Scrolls on its own beside the questions, so the keyboard must be able to reach it.
      tabIndex={0}
      className="scroll-mt-16 rounded-xl border border-line bg-raised p-4 space-y-3 xl:sticky xl:top-[calc(7.5rem+var(--notice-height))] xl:max-h-[calc(100vh-8.5rem-var(--notice-height))] xl:overflow-y-auto"
    >
      <p className="text-sm font-semibold text-ink-soft">Đọc đoạn văn và trả lời {range}</p>
      {passage.title && (
        <h3 {...languageTextProps(language)} className="font-bold text-ink break-words">
          <MarkedText text={passage.title} />
        </h3>
      )}
      <p {...languageTextProps(language)} className="leading-relaxed text-ink whitespace-pre-line break-words">
        <MarkedText text={passage.content} />
      </p>
      {passage.source && <p className="text-xs text-ink-muted break-words">Nguồn: {passage.source}</p>}
    </div>
  );
}

/** One attempt, from the questions to the result. Give it a new `key` for the next attempt. */
function QuizForm({
  lessonId,
  draftKey,
  quiz,
  initialDraft,
  isResumed,
  headingRef,
  isReloading,
  reloadError,
  onReload,
  onRestart,
  onLessonChanged,
}: {
  lessonId: string;
  draftKey: string;
  quiz: Quiz;
  /** Null when there is no time limit. */
  initialDraft: QuizDraft | null;
  /** The draft was found in the browser, not made just now. */
  isResumed: boolean;
  headingRef: RefObject<HTMLHeadingElement>;
  isReloading: boolean;
  /** Why the last reload failed; null once one succeeds. */
  reloadError: Error | null;
  onReload: () => void;
  /** `ranOutBlank`: the time was over without a single answer, so nothing was submitted. */
  onRestart: (options?: { ranOutBlank: boolean; keepFocus: boolean }) => void;
  onLessonChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [blankWarning, setBlankWarning] = useState(false);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [isExpired, setIsExpired] = useState(false);
  /** After the deadline: the questions must be loaded again before submitting can work. */
  const [mustReload, setMustReload] = useState(false);
  const isSending = useRef(false);
  /** The time was already over when this page was opened. */
  const openedExpired = useRef(false);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const voice = useVoice(quiz.language?.ttsLocale);

  const draft = useQuizDraft(draftKey, initialDraft, isResumed, (claimed) => {
    setAnswers(claimed.answers);
    setDeadline(claimed.deadline);
    openedExpired.current = claimed.deadline <= Date.now();
  });

  const blankCount = countBlank(quiz, answers);

  const submit = useMutation({
    /** Null when the time is over and nothing was answered: such an attempt is not submitted. */
    mutationFn: async ({ reloadFirst, isLate }: { reloadFirst: boolean; isLate: boolean }) => {
      let current = quiz;
      if (isLate && Object.values(answers).every((answer) => !answer.trim())) return null;
      if (reloadFirst) {
        // Here and not with a refetch, which would wait for the network to come back.
        await queryClient.cancelQueries({ queryKey: quizKey(lessonId) });
        current = await apiClient.getLessonQuiz(lessonId);
        queryClient.setQueryData<Quiz>(quizKey(lessonId), (shown) => shown && current);
        setMustReload(false);
      }
      if (isLate && countBlank(current, answers) === current.questions.length) return null;
      return apiClient.submitQuiz(
        lessonId,
        current.questions.map((q) => ({ questionId: q.id, answer: usableAnswer(q, answers) }))
      );
    },
    // These also run after the learner has left the page.
    onSuccess: (saved) => {
      draft.finish();
      if (!saved) return;
      setResult(saved);
      onLessonChanged();
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 409) setMustReload(true);
      if (error.status === 404) {
        draft.finish();
        onLessonChanged();
      }
    },
    onSettled: () => {
      isSending.current = false;
    },
  });
  const isOutdated = submit.error instanceof ApiError && submit.error.status === 409;

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const hasEnded = draft.holder === 'ended' && !result;
  useEffect(() => {
    // For the best score.
    if (hasEnded) onLessonChanged();
  }, [hasEnded]);

  const send = (reloadFirst: boolean, isLate: boolean) => {
    if (isSending.current || !draft.save({})) return;
    isSending.current = true;
    setMustReload(reloadFirst);
    submit.mutate(
      { reloadFirst, isLate },
      // Only while the learner is still here.
      { onSuccess: (saved) => !saved && onRestart({ ranOutBlank: true, keepFocus: openedExpired.current }) }
    );
  };

  const expire = () => {
    setIsExpired(true);
    setBlankWarning(false);
    // Tried before, by this page or before a reload: the server may have the answers, so only a click sends them again.
    if (draft.wasSent()) return;
    // Noted before sending, for the same reason. What the learner is submitting right now counts as the one time.
    if (draft.save({ sent: true })) send(isOutdated || isReloading || Boolean(reloadError), true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submit.isPending || result) return;
    if (isExpired) return send(mustReload, true);
    if (isReloading || reloadError || isOutdated) return;
    if (blankCount > 0 && !blankWarning) setBlankWarning(true);
    else send(false, false);
  };

  const reload = () => {
    submit.reset();
    setBlankWarning(false);
    onReload();
  };

  if (!result && draft.holder !== 'here') {
    if (draft.holder === null) return null;
    return (
      <div className="space-y-3 rounded-xl border border-line p-4">
        <StatusText tone="warning" role="status">
          {hasEnded ? 'Bài này đã được nộp hoặc đã hết giờ ở tab khác.' : 'Bài này đang được làm ở tab khác.'}
        </StatusText>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (hasEnded) return onRestart();
            draft.claim();
            headingRef.current?.focus({ preventScroll: true });
          }}
        >
          {hasEnded ? 'Làm lại' : 'Làm tiếp ở đây'}
        </Button>
      </div>
    );
  }

  const passageOf = (question: QuizQuestion) => quiz.passages?.find((p) => p.id === question.passageId) ?? null;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {deadline !== null && !isExpired && !result && (
        <QuizClock deadline={deadline} isResumed={isResumed} onExpire={expire} />
      )}

      {result && (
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
          {submit.variables?.isLate && 'Đã hết giờ. '}
          {result.passed ? 'Bạn đã đạt quiz!' : `Chưa đạt, cần ${result.passPercent}%.`} Đúng {result.correctCount}/
          {result.totalCount} câu ({result.scorePercent}%).
        </p>
      )}

      {groupByPassage(quiz.questions, passageOf).map(({ passage, start, items }) => {
        const fields = items.map((question, index) => (
          <QuestionField
            key={question.id}
            question={question}
            number={start + index + 1}
            language={quiz.language}
            voice={voice}
            value={usableAnswer(question, answers)}
            result={result?.results.find((r) => r.questionId === question.id)}
            disabled={Boolean(result) || submit.isPending || isExpired}
            onChange={(value) => {
              const next = { ...answers, [question.id]: value };
              if (!draft.save({ answers: next })) return;
              setBlankWarning(false);
              setAnswers(next);
            }}
          />
        ));
        return passage ? (
          <div key={items[0].id} className="space-y-4 xl:grid xl:grid-cols-2 xl:items-start xl:gap-4 xl:space-y-0">
            <PassageText passage={passage} range={questionRange(start, items.length)} language={quiz.language} />
            <div className="min-w-0 space-y-4">{fields}</div>
          </div>
        ) : (
          <div key={items[0].id} className="space-y-4">
            {fields}
          </div>
        );
      })}

      {isExpired && !result && (
        <StatusText tone="warning" role="status">
          {submit.isPending
            ? 'Đã hết giờ. Đang nộp bài...'
            : isOutdated
              ? 'Đã hết giờ. Đề vừa được sửa. Câu mới sẽ tính là bỏ trống.'
              : submit.error
                ? 'Đã hết giờ. Bài chưa được nộp, câu trả lời của bạn vẫn được giữ.'
                : 'Đã hết giờ. Lần nộp trước chưa có kết quả, hãy bấm nút dưới đây để nộp lại.'}
        </StatusText>
      )}
      {submit.error && !(isExpired && isOutdated) && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(submit.error, 'Không nộp được bài. Vui lòng thử lại.')}
        </StatusText>
      )}
      {reloadError && !isReloading && !isExpired && (
        <StatusText tone="danger" role="alert">
          Không tải lại được câu hỏi: {getUserErrorMessage(reloadError, 'vui lòng thử lại.')}
        </StatusText>
      )}
      {blankWarning && !result && !submit.error && (
        <StatusText tone="warning" role="status">
          Còn {blankCount} câu chưa trả lời, sẽ tính là sai. Bấm lần nữa để nộp.
        </StatusText>
      )}

      {/* Keys: without them React reuses one <button>, and the click on "Làm lại" would also submit the form. */}
      {result ? (
        <Button key="restart" type="button" size="lg" variant="outline" className="scroll-mt-16" onClick={() => onRestart()}>
          <RotateCcw className="w-4 h-4" /> Làm lại
        </Button>
      ) : isExpired ? (
        <Button key="late" type="submit" size="lg" className="scroll-mt-16" disabled={submit.isPending}>
          {submit.isPending ? 'Đang nộp bài...' : mustReload ? 'Tải lại đề và nộp' : 'Nộp lại'}
        </Button>
      ) : isOutdated || isReloading || reloadError ? (
        <Button
          key="reload"
          type="button"
          size="lg"
          variant="outline"
          className="scroll-mt-16"
          disabled={isReloading}
          onClick={reload}
        >
          <RotateCcw className="w-4 h-4" />{' '}
          {isReloading ? 'Đang tải lại câu hỏi...' : reloadError ? 'Thử lại' : 'Tải lại câu hỏi'}
        </Button>
      ) : (
        <Button key="submit" type="submit" size="lg" className="scroll-mt-16" disabled={submit.isPending}>
          {submit.isPending ? 'Đang chấm...' : blankWarning ? 'Vẫn nộp bài' : 'Nộp bài'}
        </Button>
      )}
    </form>
  );
}

/** The quiz at the end of a lesson. Give it `key={lessonId}` so answers never carry over to another lesson. */
export function QuizSection({
  lessonId,
  userId,
  summary,
  headingRef,
  onLessonChanged,
}: {
  lessonId: string;
  /** Whose attempt it is: people may share a browser. */
  userId: string;
  summary: LessonQuiz;
  headingRef: RefObject<HTMLHeadingElement>;
  /** Called after each graded attempt, and when the quiz turns out to be gone. */
  onLessonChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const draftKey = quizDraftKey(userId, lessonId);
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
        const fresh = minutes ? { deadline: Date.now() + minutes * 60_000, minutes, answers: {}, owner: '', sent: false } : null;
        setAttempt({ draft: running ?? fresh, isResumed: running !== null });
        headingRef.current?.focus({ preventScroll: true });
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
    // Trying again would never help, so let the page drop this section.
    onLessonChanged();
    // Once per answer of the server: when the page could not load the lesson again, the next click must tell it again.
  }, [isGone, quiz.errorUpdateCount]);

  const restart = (options?: { ranOutBlank: boolean; keepFocus: boolean }) => {
    setAttempt(null);
    setRound((n) => n + 1);
    setRanOutBlank(options?.ranOutBlank === true);
    start.reset();
    if (limit === null) void quiz.refetch();
    if (options?.keepFocus) return;
    headingRef.current?.scrollIntoView({ block: 'start' });
    headingRef.current?.focus({ preventScroll: true });
  };

  return (
    <section aria-labelledby="quiz-heading" className="space-y-4 pt-6 border-t border-line">
      <div className="space-y-1">
        <h2
          id="quiz-heading"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-6 flex items-center gap-2 text-xl font-bold text-ink"
        >
          <ListChecks className="w-5 h-5 text-accent-text" /> Quiz cuối bài
        </h2>
        <p className="text-sm text-ink-soft">
          {summary.questionCount} câu · Đạt từ {summary.passPercent}%{limit !== null && ` · ${limit} phút`}
          {summary.bestScorePercent !== null && ` · Điểm cao nhất của bạn: ${summary.bestScorePercent}%`}
        </p>
      </div>

      {ranOutBlank && (
        <StatusText tone="warning" role="alert">
          Đã hết giờ, bạn chưa trả lời câu nào nên bài không được nộp.
        </StatusText>
      )}

      {!attempt && limit !== null ? (
        <div className="space-y-3 rounded-xl border border-line bg-raised p-4">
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
          <Button type="button" size="lg" disabled={start.isPending} onClick={handleStart}>
            {start.isPending ? 'Đang tải câu hỏi...' : 'Bắt đầu làm bài'}
          </Button>
        </div>
      ) : quiz.isLoading ? (
        <p role="status" className="py-6 text-center text-sm text-ink-muted">
          Đang tải quiz...
        </p>
      ) : quiz.data ? (
        <QuizForm
          key={round}
          lessonId={lessonId}
          draftKey={draftKey}
          quiz={quiz.data}
          initialDraft={attempt?.draft ?? null}
          isResumed={attempt?.isResumed ?? false}
          headingRef={headingRef}
          isReloading={quiz.isFetching}
          reloadError={quiz.error}
          onReload={() => void quiz.refetch()}
          onRestart={restart}
          onLessonChanged={onLessonChanged}
        />
      ) : (
        <div className="py-6 text-center space-y-3">
          <StatusText tone="danger" role="alert" className="justify-center">
            {getUserErrorMessage(quiz.error, 'Không tải được quiz.')}
          </StatusText>
          <Button variant="outline" size="sm" disabled={quiz.isFetching} onClick={() => void quiz.refetch()}>
            Tải lại
          </Button>
        </div>
      )}
    </section>
  );
}
