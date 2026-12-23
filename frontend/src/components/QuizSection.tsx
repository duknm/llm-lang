// LỊCH SỬ THAY ĐỔI
// 2026-12-23: không cho nộp khi đang tải lại đề, báo lỗi khi tải lại thất bại; thông báo trượt dùng ngưỡng đã chấm
// 2026-12-23: tạo file

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ListChecks, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { Button, Input } from '@/components/ui/primitives';
import { speak, useVoice } from '@/lib/speech';
import { cn, languageTextProps } from '@/lib/utils';
import type { Language, LessonQuiz, Quiz, QuizAnswerResult, QuizAttemptResult, QuizQuestion } from '@/types/api';

const MAX_ANSWER_LENGTH = 300;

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
        onClick={() => voice && speak(text, voice, () => setFailed(true))}
      >
        <Volume2 className="w-4 h-4" /> {voice ? 'Nghe' : 'Đang tìm giọng đọc...'}
      </Button>
    );
  }

  return (
    <div className="space-y-2 text-sm text-amber-800 dark:text-amber-200">
      <p>
        {failed
          ? 'Không phát được âm thanh trên thiết bị này.'
          : `Thiết bị này không có giọng đọc${language ? ` ${language.name} (${language.ttsLocale})` : ' phù hợp'}.`}{' '}
        Bạn có thể xem chữ để làm câu này.
      </p>
      {textShown ? (
        <p
          {...languageTextProps(language)}
          ref={focusElement}
          tabIndex={-1}
          className="text-lg text-slate-900 dark:text-white break-words focus:outline-none"
        >
          {text}
        </p>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setTextShown(true)}>
          Hiện chữ
        </Button>
      )}
    </div>
  );
}

function AnswerResult({ result, language }: { result: QuizAnswerResult; language: Language | null }) {
  const Icon = result.isCorrect ? CheckCircle2 : XCircle;
  return (
    <div className="space-y-1 text-sm">
      <p
        className={cn(
          'flex items-center gap-1.5 font-semibold',
          result.isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
        )}
      >
        <Icon className="w-4 h-4 shrink-0" /> {result.isCorrect ? 'Đúng' : 'Sai'}
      </p>
      {!result.isCorrect && (
        <p className="text-slate-700 dark:text-slate-300 break-words">
          Đáp án đúng: <strong {...languageTextProps(language)}>{result.correctAnswers.join(' / ')}</strong>
        </p>
      )}
      {result.explanation && (
        <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line break-words">{result.explanation}</p>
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
    <fieldset className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
      <legend className="px-1 text-xs font-semibold text-slate-500">Câu {number}</legend>
      <p {...languageTextProps(language)} className="font-medium text-slate-900 dark:text-white whitespace-pre-line break-words">
        {question.prompt}
      </p>
      {question.audioText && <AudioPrompt text={question.audioText} language={language} voice={voice} />}

      {question.type === 'SingleChoice' ? (
        <div className="space-y-2">
          {question.options.map((option) => (
            <label
              key={option}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-slate-900 dark:text-slate-100',
                'focus-within:ring-2 focus-within:ring-indigo-500/40',
                value === option
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50'
                  : 'border-slate-200 dark:border-slate-700',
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
                className="shrink-0"
              />
              <span {...languageTextProps(language)} className="min-w-0 break-words">
                {option}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <Input
          {...languageTextProps(language)}
          aria-label={`Câu trả lời cho câu ${number}`}
          className="h-11 text-base"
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

      {result && <AnswerResult result={result} language={language} />}
    </fieldset>
  );
}

function QuizForm({
  lessonId,
  quiz,
  headingRef,
  isReloading,
  reloadError,
  onReload,
  onLessonChanged,
}: {
  lessonId: string;
  quiz: Quiz;
  headingRef: RefObject<HTMLHeadingElement>;
  isReloading: boolean;
  /** Why the last reload failed; null once one succeeds. */
  reloadError: Error | null;
  onReload: () => void;
  onLessonChanged: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [blankWarning, setBlankWarning] = useState(false);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const voice = useVoice(quiz.language?.ttsLocale);

  // A reload may have removed the chosen option.
  const answerOf = (question: QuizQuestion) => {
    const answer = answers[question.id] ?? '';
    return question.type === 'TypedAnswer' || question.options.includes(answer) ? answer : '';
  };
  const blankCount = quiz.questions.filter((q) => !answerOf(q).trim()).length;

  const submit = useMutation({
    mutationFn: () =>
      apiClient.submitQuiz(lessonId, quiz.questions.map((q) => ({ questionId: q.id, answer: answerOf(q) }))),
    onSuccess: (saved) => {
      setResult(saved);
      onLessonChanged();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) onLessonChanged();
    },
  });
  const isOutdated = submit.error instanceof ApiError && submit.error.status === 409;

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submit.isPending || result || isReloading || reloadError) return;
    if (blankCount > 0 && !blankWarning) setBlankWarning(true);
    else submit.mutate();
  };

  const reload = () => {
    submit.reset();
    setBlankWarning(false);
    onReload();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {result && (
        <p
          ref={resultRef}
          tabIndex={-1}
          role="status"
          className={cn(
            'rounded-xl border p-4 text-sm font-semibold focus:outline-none',
            result.passed
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
          )}
        >
          {result.passed ? 'Bạn đã đạt quiz!' : `Chưa đạt, cần ${result.passPercent}%.`} Đúng {result.correctCount}/
          {result.totalCount} câu ({result.scorePercent}%).
        </p>
      )}

      {quiz.questions.map((question, index) => (
        <QuestionField
          key={question.id}
          question={question}
          number={index + 1}
          language={quiz.language}
          voice={voice}
          value={answerOf(question)}
          result={result?.results.find((r) => r.questionId === question.id)}
          disabled={Boolean(result) || submit.isPending}
          onChange={(value) => {
            setBlankWarning(false);
            setAnswers((prev) => ({ ...prev, [question.id]: value }));
          }}
        />
      ))}

      {submit.error && (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          {getUserErrorMessage(submit.error, 'Không nộp được bài. Vui lòng thử lại.')}
        </p>
      )}
      {reloadError && !isReloading && (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          Không tải lại được câu hỏi: {getUserErrorMessage(reloadError, 'vui lòng thử lại.')}
        </p>
      )}
      {blankWarning && !submit.error && (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-200">
          Còn {blankCount} câu chưa trả lời, sẽ tính là sai. Bấm lần nữa để nộp.
        </p>
      )}

      {/* Keys: without them React reuses one <button>, and the click on "Làm lại" would also submit the form. */}
      {result ? (
        <Button
          key="restart"
          type="button"
          size="lg"
          variant="outline"
          onClick={() => {
            setAnswers({});
            setResult(null);
            reload();
            headingRef.current?.scrollIntoView({ block: 'start' });
            headingRef.current?.focus({ preventScroll: true });
          }}
        >
          <RotateCcw className="w-4 h-4" /> Làm lại
        </Button>
      ) : isOutdated || isReloading || reloadError ? (
        <Button key="reload" type="button" size="lg" variant="outline" disabled={isReloading} onClick={reload}>
          <RotateCcw className="w-4 h-4" />{' '}
          {isReloading ? 'Đang tải lại câu hỏi...' : reloadError ? 'Thử lại' : 'Tải lại câu hỏi'}
        </Button>
      ) : (
        <Button key="submit" type="submit" size="lg" disabled={submit.isPending}>
          {submit.isPending ? 'Đang chấm...' : blankWarning ? 'Vẫn nộp bài' : 'Nộp bài'}
        </Button>
      )}
    </form>
  );
}

/** The quiz at the end of a lesson. Give it `key={lessonId}` so answers never carry over to another lesson. */
export function QuizSection({
  lessonId,
  summary,
  headingRef,
  onLessonChanged,
}: {
  lessonId: string;
  summary: LessonQuiz;
  headingRef: RefObject<HTMLHeadingElement>;
  /** Called after each graded attempt, and when the quiz turns out to be gone. */
  onLessonChanged: () => void;
}) {
  // Loaded once per visit: questions must not change while the learner is answering.
  const quiz = useQuery({
    queryKey: ['lesson-quiz', lessonId],
    queryFn: () => apiClient.getLessonQuiz(lessonId),
    staleTime: Infinity,
    gcTime: 0,
  });

  const reload = async () => {
    const { error } = await quiz.refetch();
    // The quiz is gone: trying again would never help, so let the page drop this section.
    if (error instanceof ApiError && error.status === 404) onLessonChanged();
  };

  return (
    <section aria-labelledby="quiz-heading" className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
      <div className="space-y-1">
        <h2
          id="quiz-heading"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-24 flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white focus:outline-none"
        >
          <ListChecks className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Quiz cuối bài
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {summary.questionCount} câu · Đạt từ {summary.passPercent}%
          {summary.bestScorePercent !== null && ` · Điểm cao nhất của bạn: ${summary.bestScorePercent}%`}
        </p>
      </div>

      {quiz.isLoading ? (
        <p role="status" className="py-6 text-center text-sm text-slate-500">
          Đang tải quiz...
        </p>
      ) : quiz.data ? (
        <QuizForm
          lessonId={lessonId}
          quiz={quiz.data}
          headingRef={headingRef}
          isReloading={quiz.isFetching}
          reloadError={quiz.error}
          onReload={() => void reload()}
          onLessonChanged={onLessonChanged}
        />
      ) : (
        <div className="py-6 text-center space-y-3">
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {getUserErrorMessage(quiz.error, 'Không tải được quiz.')}
          </p>
          <Button variant="outline" size="sm" disabled={quiz.isFetching} onClick={() => void quiz.refetch()}>
            Tải lại
          </Button>
        </div>
      )}
    </section>
  );
}
