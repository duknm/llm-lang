// LỊCH SỬ THAY ĐỔI
// 2026-12-24: ô gõ đáp án không mờ khi đã có kết quả
// 2026-12-24: có kết quả rồi thì không còn cảnh báo câu bỏ trống
// 2026-12-24: màu theo vai trò, mọi câu báo có icon, mèo vui khi đạt quiz, viền focus chung
// 2026-12-23: không cho nộp khi đang tải lại đề, báo lỗi khi tải lại thất bại; thông báo trượt dùng ngưỡng đã chấm
// 2026-12-23: tạo file

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ListChecks, RotateCcw, TriangleAlert, Volume2, XCircle } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { Cat } from '@/components/Cat';
import { StatusText } from '@/components/StatusText';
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
          className="text-lg text-ink break-words"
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
          result.isCorrect ? 'text-success' : 'text-danger'
        )}
      >
        <Icon className="w-4 h-4 shrink-0" /> {result.isCorrect ? 'Đúng' : 'Sai'}
      </p>
      {!result.isCorrect && (
        <p className="text-ink-soft break-words">
          Đáp án đúng: <strong {...languageTextProps(language)}>{result.correctAnswers.join(' / ')}</strong>
        </p>
      )}
      {result.explanation && (
        <p className="text-ink-soft whitespace-pre-line break-words">{result.explanation}</p>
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
        {question.prompt}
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
          className={cn('h-11 text-base', result && 'disabled:opacity-100')}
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
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(submit.error, 'Không nộp được bài. Vui lòng thử lại.')}
        </StatusText>
      )}
      {reloadError && !isReloading && (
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
          {summary.questionCount} câu · Đạt từ {summary.passPercent}%
          {summary.bestScorePercent !== null && ` · Điểm cao nhất của bạn: ${summary.bestScorePercent}%`}
        </p>
      </div>

      {quiz.isLoading ? (
        <p role="status" className="py-6 text-center text-sm text-ink-muted">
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
